import { describe, expect, it } from 'vitest'
import {
  extractTokenRefs,
  normalizeScryfallCard,
  SCRYFALL_ACCEPT_HEADER,
  ScryfallClient,
  type CacheAdapter,
  type RawScryfallCard,
} from '../scryfall'
import type { ParsedDeckLine } from '../../types/deck'

function createMemoryCache(nowFn: () => number): CacheAdapter {
  const store = new Map<string, { value: unknown; cachedAt: number }>()
  return {
    async get<T>(key: string, ttlMs = 24 * 60 * 60 * 1000): Promise<T | null> {
      const entry = store.get(key)
      if (!entry) return null
      if (nowFn() - entry.cachedAt > ttlMs) return null
      return entry.value as T
    },
    async set<T>(key: string, value: T): Promise<void> {
      store.set(key, { value, cachedAt: nowFn() })
    },
  }
}

describe('ScryfallClient', () => {
  it('extracts card_faces images for double-faced / modal double-faced cards', () => {
    const rawMdfc: RawScryfallCard = {
      id: 'znr-180',
      oracle_id: 'oracle-bala-ged',
      name: 'Bala Ged Recovery // Bala Ged Sanctuary',
      type_line: 'Sorcery // Land',
      set: 'ZNR',
      collector_number: '180',
      card_faces: [
        {
          name: 'Bala Ged Recovery',
          type_line: 'Sorcery',
          image_uris: { normal: 'https://img.test/front.jpg' },
        },
        {
          name: 'Bala Ged Sanctuary',
          type_line: 'Land',
          image_uris: { normal: 'https://img.test/back.jpg' },
        },
      ],
    }

    const normalized = normalizeScryfallCard(rawMdfc)
    expect(normalized.imageUri).toBe('https://img.test/front.jpg')
    expect(normalized.backImageUri).toBe('https://img.test/back.jpg')
    expect(normalized.primaryType).toBe('Sorcery')
    expect(normalized.isBasicLand).toBe(false)
    expect(normalized.setCode).toBe('znr')
  })

  it('sends Accept header, throttles to >=500ms spacing, and chunks POST /cards/collection by 75', async () => {
    let clock = 1000
    const requestTimestamps: number[] = []
    const batchSizes: number[] = []
    const acceptHeaders: string[] = []

    const mockFetch: typeof fetch = async (input, init) => {
      requestTimestamps.push(clock)
      const headers = new Headers(init?.headers)
      acceptHeaders.push(headers.get('Accept') ?? '')

      const url = String(input)
      if (url.endsWith('/cards/collection')) {
        const body = JSON.parse(String(init?.body)) as { identifiers: Array<{ name: string }> }
        batchSizes.push(body.identifiers.length)
        const data: RawScryfallCard[] = body.identifiers.map((id, idx) => ({
          id: `id-${id.name}-${idx}`,
          oracle_id: `oracle-${id.name}`,
          name: id.name,
          type_line: 'Artifact',
          image_uris: { normal: `https://img.test/${id.name}.jpg` },
          set: 'cmm',
          collector_number: String(idx + 1),
        }))
        return new Response(JSON.stringify({ data, not_found: [] }), { status: 200 })
      }
      return new Response('{}', { status: 404 })
    }

    const client = new ScryfallClient({
      fetchFn: mockFetch,
      minSpacingMs: 500,
      nowFn: () => clock,
      sleepFn: async (ms) => {
        clock += ms
      },
      cache: createMemoryCache(() => clock),
    })

    const lines: ParsedDeckLine[] = Array.from({ length: 100 }, (_, i) => ({
      quantity: 1,
      name: `Test Card ${i + 1}`,
      isCommander: false,
      rawLine: `1 Test Card ${i + 1}`,
    }))

    const result = await client.resolveDeckLines(lines)
    expect(result.resolved).toHaveLength(100)
    expect(result.unmatched).toHaveLength(0)

    // 100 unique cards -> 2 batches: 75 + 25
    expect(batchSizes).toEqual([75, 25])
    expect(acceptHeaders).toEqual([SCRYFALL_ACCEPT_HEADER, SCRYFALL_ACCEPT_HEADER])
    expect(requestTimestamps[1] - requestTimestamps[0]).toBeGreaterThanOrEqual(500)

    // Re-resolving within 24 hours should hit cache with 0 additional network calls
    const cachedResult = await client.resolveDeckLines(lines)
    expect(cachedResult.resolved).toHaveLength(100)
    expect(requestTimestamps).toHaveLength(2)

    // Advancing clock past 24 hours expires cache
    clock += 24 * 60 * 60 * 1000 + 1
    await client.resolveDeckLines(lines.slice(0, 1))
    expect(requestTimestamps).toHaveLength(3)
  })

  it('extracts only component="token" parts and deduplicates identical tokens across printings by oracle_id', async () => {
    const ORC_BOWMASTERS_ID = '11111111-1111-4111-8111-111111111111'
    const SMOTHERING_TITHE_ID = '22222222-2222-4222-8222-222222222222'
    const DOCKSIDE_ID = '33333333-3333-4333-8333-333333333333'
    const ISLAND_ID = '44444444-4444-4444-8444-444444444444'

    const ORC_ARMY_TOKEN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const TREASURE_RNA_TOKEN_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    const TREASURE_2X2_TOKEN_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

    const rawCatalog = new Map<string, RawScryfallCard>([
      [
        ORC_BOWMASTERS_ID,
        {
          id: ORC_BOWMASTERS_ID,
          oracle_id: 'oracle-bowmasters',
          name: 'Orcish Bowmasters',
          type_line: 'Creature — Orc Archer',
          set: 'ltr',
          collector_number: '103',
          all_parts: [
            {
              id: ORC_ARMY_TOKEN_ID,
              component: 'token',
              name: 'Orc Army',
              type_line: 'Token Creature — Orc Army',
            },
            {
              id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
              component: 'combo_piece',
              name: 'Some Unrelated Combo Piece',
              type_line: 'Artifact',
            },
          ],
        },
      ],
      [
        SMOTHERING_TITHE_ID,
        {
          id: SMOTHERING_TITHE_ID,
          oracle_id: 'oracle-tithe',
          name: 'Smothering Tithe',
          type_line: 'Enchantment',
          set: 'rna',
          collector_number: '22',
          all_parts: [
            {
              id: TREASURE_RNA_TOKEN_ID,
              component: 'token',
              name: 'Treasure',
              type_line: 'Token Artifact — Treasure',
            },
          ],
        },
      ],
      [
        DOCKSIDE_ID,
        {
          id: DOCKSIDE_ID,
          oracle_id: 'oracle-dockside',
          name: 'Dockside Extortionist',
          type_line: 'Creature — Goblin Pirate',
          set: '2x2',
          collector_number: '107',
          all_parts: [
            {
              id: TREASURE_2X2_TOKEN_ID,
              component: 'token',
              name: 'Treasure',
              type_line: 'Token Artifact — Treasure',
            },
          ],
        },
      ],
      [
        ORC_ARMY_TOKEN_ID,
        {
          id: ORC_ARMY_TOKEN_ID,
          oracle_id: 'oracle-token-orc-army',
          name: 'Orc Army',
          type_line: 'Token Creature — Orc Army',
          power: '0',
          toughness: '0',
          colors: ['B'],
          image_uris: { normal: 'https://img.test/orc-army.jpg' },
          set: 'tltr',
          collector_number: '7',
        },
      ],
      [
        TREASURE_RNA_TOKEN_ID,
        {
          id: TREASURE_RNA_TOKEN_ID,
          oracle_id: 'oracle-token-treasure',
          name: 'Treasure',
          type_line: 'Token Artifact — Treasure',
          oracle_text: '{T}, Sacrifice this artifact: Add one mana of any color.',
          colors: [],
          image_uris: { normal: 'https://img.test/treasure-rna.jpg' },
          set: 'trna',
          collector_number: '12',
        },
      ],
      [
        TREASURE_2X2_TOKEN_ID,
        {
          id: TREASURE_2X2_TOKEN_ID,
          oracle_id: 'oracle-token-treasure',
          name: 'Treasure',
          type_line: 'Token Artifact — Treasure',
          oracle_text: '{T}, Sacrifice this artifact: Add one mana of any color.',
          colors: [],
          image_uris: { normal: 'https://img.test/treasure-2x2.jpg' },
          set: 't2x2',
          collector_number: '31',
        },
      ],
    ])

    expect(extractTokenRefs(rawCatalog.get(ORC_BOWMASTERS_ID)!)).toEqual([
      {
        id: ORC_ARMY_TOKEN_ID,
        name: 'Orc Army',
        typeLine: 'Token Creature — Orc Army',
      },
    ])

    let clock = 5000
    const requestBodies: Array<Array<{ id?: string; name?: string }>> = []
    const mockFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/cards/collection')) {
        const body = JSON.parse(String(init?.body)) as {
          identifiers: Array<{ id?: string; name?: string }>
        }
        requestBodies.push(body.identifiers)
        const data = body.identifiers
          .map((ident) => (ident.id ? rawCatalog.get(ident.id) : undefined))
          .filter((c): c is RawScryfallCard => Boolean(c))
        return new Response(JSON.stringify({ data, not_found: [] }), { status: 200 })
      }
      return new Response('{}', { status: 404 })
    }

    const client = new ScryfallClient({
      fetchFn: mockFetch,
      minSpacingMs: 500,
      nowFn: () => clock,
      sleepFn: async (ms) => {
        clock += ms
      },
      cache: createMemoryCache(() => clock),
    })

    const deckCards = [
      { scryfallId: ORC_BOWMASTERS_ID, name: 'Orcish Bowmasters', isBasicLand: false },
      { scryfallId: SMOTHERING_TITHE_ID, name: 'Smothering Tithe', isBasicLand: false },
      { scryfallId: DOCKSIDE_ID, name: 'Dockside Extortionist', isBasicLand: false },
      { scryfallId: ISLAND_ID, name: 'Island', isBasicLand: true },
    ]

    const entries = await client.resolveDeckTokens(deckCards)

    // Basic land was skipped: batch 1 queried only the 3 non-basic cards; batch 2 queried 3 token IDs
    expect(requestBodies).toHaveLength(2)
    expect(requestBodies[0]).toHaveLength(3)
    expect(requestBodies[1]).toHaveLength(3)

    // Deduplicated to 2 unique tokens (Orc Army + merged Treasure)
    expect(entries).toHaveLength(2)
    expect(entries[0].token.name).toBe('Orc Army')
    expect(entries[0].token.power).toBe('0')
    expect(entries[0].token.toughness).toBe('0')
    expect(entries[0].createdBy).toEqual(['Orcish Bowmasters'])

    expect(entries[1].token.name).toBe('Treasure')
    expect(entries[1].createdBy).toEqual(['Dockside Extortionist', 'Smothering Tithe'])

    // Repeat call within 24h hits cache with 0 extra network requests
    const cachedEntries = await client.resolveDeckTokens(deckCards)
    expect(cachedEntries).toEqual(entries)
    expect(requestBodies).toHaveLength(2)
  })
})
