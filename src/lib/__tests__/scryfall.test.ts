import { describe, expect, it } from 'vitest'
import {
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
})
