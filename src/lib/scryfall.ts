import { classifyPrimaryType, isBasicLandTypeLine } from './cardClassifier'
import { CACHE_TTL_MS, getCachedValue, setCachedValue } from './localCache'
import type {
  DeckTokenEntry,
  NormalizedScryfallCard,
  ParsedDeckLine,
  RelatedTokenRef,
  ResolvedTokenCard,
} from '../types/deck'

export const SCRYFALL_API_BASE = 'https://api.scryfall.com'
export const SCRYFALL_ACCEPT_HEADER = 'application/json;q=0.9,*/*;q=0.8'
export const SCRYFALL_MIN_SPACING_MS = 500 // max 2 requests / second
export const SCRYFALL_COLLECTION_BATCH_SIZE = 75

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type ScryfallImageUris = {
  small?: string
  normal?: string
  large?: string
  png?: string
  art_crop?: string
}

type ScryfallCardFace = {
  name?: string
  type_line?: string
  oracle_text?: string
  power?: string
  toughness?: string
  colors?: string[]
  image_uris?: ScryfallImageUris
}

export type ScryfallRelatedPart = {
  object?: string
  id: string
  component: string
  name: string
  type_line?: string
  uri?: string
}

export type RawScryfallCard = {
  id: string
  oracle_id?: string
  name: string
  type_line?: string
  oracle_text?: string
  power?: string
  toughness?: string
  colors?: string[]
  image_uris?: ScryfallImageUris
  card_faces?: ScryfallCardFace[]
  all_parts?: ScryfallRelatedPart[]
  set: string
  set_name?: string
  collector_number: string
  prices?: {
    usd?: string | null
    usd_foil?: string | null
    usd_etched?: string | null
  }
}

type ScryfallCollectionIdentifier =
  | { id: string }
  | { set: string; collector_number: string }
  | { name: string; set?: string }

export type CacheAdapter = {
  get: <T>(key: string, ttlMs?: number) => Promise<T | null>
  set: <T>(key: string, value: T) => Promise<void>
}

export type ScryfallClientOptions = {
  fetchFn?: typeof fetch
  minSpacingMs?: number
  cacheTtlMs?: number
  nowFn?: () => number
  sleepFn?: (ms: number) => Promise<void>
  cache?: CacheAdapter
}

export type ResolveBatchResult = {
  resolved: Array<{ line: ParsedDeckLine; card: NormalizedScryfallCard }>
  unmatched: ParsedDeckLine[]
}

const defaultCache: CacheAdapter = {
  get: <T>(key: string, ttlMs = CACHE_TTL_MS) => getCachedValue<T>(key, ttlMs),
  set: <T>(key: string, value: T) => setCachedValue<T>(key, value),
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function pickBestImage(uris?: ScryfallImageUris): string | undefined {
  if (!uris) return undefined
  return uris.normal ?? uris.large ?? uris.small ?? uris.png
}

function parseScryfallPriceUsd(prices?: RawScryfallCard['prices']): number | undefined {
  if (!prices) return undefined
  const raw = prices.usd ?? prices.usd_foil ?? prices.usd_etched
  if (!raw) return undefined
  const num = Number.parseFloat(raw)
  if (!Number.isFinite(num) || num < 0) return undefined
  return Math.round(num * 100) / 100
}

export function extractTokenRefs(raw: RawScryfallCard): RelatedTokenRef[] {
  if (!Array.isArray(raw.all_parts) || raw.all_parts.length === 0) {
    return []
  }

  const seenIds = new Set<string>()
  const refs: RelatedTokenRef[] = []
  for (const part of raw.all_parts) {
    if (!part || part.component !== 'token' || !part.id || !part.name) continue
    if (seenIds.has(part.id)) continue
    seenIds.add(part.id)
    refs.push({
      id: part.id,
      name: part.name,
      typeLine: part.type_line ?? 'Token',
    })
  }
  return refs
}

export function normalizeScryfallToken(raw: RawScryfallCard): ResolvedTokenCard {
  const frontFace = raw.card_faces?.[0]
  const backFace = raw.card_faces?.[1]
  const frontUris = raw.image_uris ?? frontFace?.image_uris
  const backUris = !raw.image_uris ? backFace?.image_uris : undefined

  const typeLine =
    raw.type_line ??
    raw.card_faces
      ?.map((f) => f.type_line)
      .filter(Boolean)
      .join(' // ') ??
    'Token'

  const oracleText =
    raw.oracle_text ??
    raw.card_faces
      ?.map((f) => f.oracle_text)
      .filter(Boolean)
      .join('\n—\n')

  const power = raw.power ?? frontFace?.power
  const toughness = raw.toughness ?? frontFace?.toughness
  const colors = raw.colors ?? frontFace?.colors ?? []
  const imageUri = pickBestImage(frontUris) ?? ''
  const backImageUri = pickBestImage(backUris)

  const token: ResolvedTokenCard = {
    scryfallId: raw.id,
    oracleId: raw.oracle_id ?? `${raw.name.toLowerCase()}::${typeLine.toLowerCase()}`,
    name: raw.name,
    typeLine,
    imageUri,
    colors,
    setCode: raw.set.toLowerCase(),
    collectorNumber: raw.collector_number,
  }

  if (backImageUri) token.backImageUri = backImageUri
  if (power !== undefined) token.power = power
  if (toughness !== undefined) token.toughness = toughness
  if (oracleText) token.oracleText = oracleText

  return token
}

export function normalizeScryfallCard(raw: RawScryfallCard): NormalizedScryfallCard {
  const frontUris = raw.image_uris ?? raw.card_faces?.[0]?.image_uris
  const backUris = !raw.image_uris ? raw.card_faces?.[1]?.image_uris : undefined

  const typeLine =
    raw.type_line ??
    raw.card_faces
      ?.map((f) => f.type_line)
      .filter(Boolean)
      .join(' // ') ??
    'Artifact'

  const oracleId = raw.oracle_id ?? raw.id
  const imageUri = pickBestImage(frontUris) ?? ''
  const backImageUri = pickBestImage(backUris)
  const priceUsd = parseScryfallPriceUsd(raw.prices)
  const tokens = extractTokenRefs(raw)

  const normalized: NormalizedScryfallCard = {
    oracleId,
    scryfallId: raw.id,
    name: raw.name,
    typeLine,
    primaryType: classifyPrimaryType(typeLine),
    isBasicLand: isBasicLandTypeLine(typeLine),
    imageUri,
    setCode: raw.set.toLowerCase(),
    collectorNumber: raw.collector_number,
    tokens,
  }

  if (backImageUri) {
    normalized.backImageUri = backImageUri
  }
  if (raw.set_name) {
    normalized.setName = raw.set_name
  }
  if (priceUsd !== undefined) {
    normalized.priceUsd = priceUsd
  }

  return normalized
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

function lineCacheKey(line: ParsedDeckLine): string {
  if (line.setCode && line.collectorNumber) {
    return `print:${line.setCode.toLowerCase()}:${line.collectorNumber.toLowerCase()}`
  }
  if (line.setCode) {
    return `nameset:${normalizeNameKey(line.name)}:${line.setCode.toLowerCase()}`
  }
  return `name:${normalizeNameKey(line.name)}`
}

export class ScryfallClient {
  private readonly fetchFn: typeof fetch
  private readonly minSpacingMs: number
  private readonly cacheTtlMs: number
  private readonly nowFn: () => number
  private readonly sleepFn: (ms: number) => Promise<void>
  private readonly cache: CacheAdapter

  private queueTail: Promise<void> = Promise.resolve()
  private lastRequestStart = 0

  constructor(options: ScryfallClientOptions = {}) {
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init))
    this.minSpacingMs = options.minSpacingMs ?? SCRYFALL_MIN_SPACING_MS
    this.cacheTtlMs = options.cacheTtlMs ?? CACHE_TTL_MS
    this.nowFn = options.nowFn ?? (() => Date.now())
    this.sleepFn = options.sleepFn ?? defaultSleep
    this.cache = options.cache ?? defaultCache
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const now = this.nowFn()
      if (this.lastRequestStart > 0) {
        const elapsed = now - this.lastRequestStart
        const waitMs = this.minSpacingMs - elapsed
        if (waitMs > 0) {
          await this.sleepFn(waitMs)
        }
      }
      this.lastRequestStart = this.nowFn()
      return task()
    }

    const result = this.queueTail.then(run, run)
    this.queueTail = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  private async requestJson<T>(url: string, init: RequestInit = {}): Promise<T | null> {
    return this.enqueue(async () => {
      const headers = new Headers(init.headers)
      headers.set('Accept', SCRYFALL_ACCEPT_HEADER)
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json')
      }

      const response = await this.fetchFn(url, {
        ...init,
        headers,
      })

      if (response.status === 404) {
        return null
      }

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        throw new Error(`Scryfall API error (${response.status}): ${text || response.statusText}`)
      }

      return (await response.json()) as T
    })
  }

  private async cacheNormalizedCard(
    card: NormalizedScryfallCard,
    extraKey?: string,
  ): Promise<void> {
    const writes: Array<Promise<void>> = [
      this.cache.set(`print:${card.setCode}:${card.collectorNumber.toLowerCase()}`, card),
      this.cache.set(`name:${normalizeNameKey(card.name)}`, card),
    ]

    // Also cache by front face name for DFCs/MDFCs (e.g. "Bala Ged Recovery")
    if (card.name.includes(' // ')) {
      const frontName = card.name.split(' // ')[0]
      if (frontName) {
        writes.push(this.cache.set(`name:${normalizeNameKey(frontName)}`, card))
      }
    }

    if (card.tokens !== undefined) {
      writes.push(this.cache.set(`cardtokens:${card.scryfallId}`, card.tokens))
    }

    if (extraKey) {
      writes.push(this.cache.set(extraKey, card))
    }

    await Promise.all(writes)
  }

  async searchCards(query: string): Promise<NormalizedScryfallCard[]> {
    const trimmed = query.trim()
    if (trimmed.length < 2) return []

    const cacheKey = `search:${trimmed.toLowerCase()}`
    const cached = await this.cache.get<NormalizedScryfallCard[]>(cacheKey, this.cacheTtlMs)
    if (cached) return cached

    const url = `${SCRYFALL_API_BASE}/cards/search?q=${encodeURIComponent(trimmed)}&order=edhrec`
    const data = await this.requestJson<{ data?: RawScryfallCard[] }>(url)
    const cards = (data?.data ?? []).slice(0, 24).map(normalizeScryfallCard)

    await this.cache.set(cacheKey, cards)
    for (const card of cards.slice(0, 12)) {
      await this.cacheNormalizedCard(card)
    }

    return cards
  }

  async fetchPrintings(oracleId: string): Promise<NormalizedScryfallCard[]> {
    const cacheKey = `prints:${oracleId}`
    const cached = await this.cache.get<NormalizedScryfallCard[]>(cacheKey, this.cacheTtlMs)
    if (cached) return cached

    const url = `${SCRYFALL_API_BASE}/cards/search?q=${encodeURIComponent(`oracleid:${oracleId}`)}&unique=prints&order=released&dir=desc`
    const data = await this.requestJson<{ data?: RawScryfallCard[] }>(url)
    const cards = (data?.data ?? []).map(normalizeScryfallCard)

    await this.cache.set(cacheKey, cards)
    return cards
  }

  async fetchNamedFuzzy(name: string): Promise<NormalizedScryfallCard | null> {
    const cacheKey = `name:${normalizeNameKey(name)}`
    const cached = await this.cache.get<NormalizedScryfallCard>(cacheKey, this.cacheTtlMs)
    if (cached) return cached

    const url = `${SCRYFALL_API_BASE}/cards/named?fuzzy=${encodeURIComponent(name)}`
    const raw = await this.requestJson<RawScryfallCard>(url)
    if (!raw) return null

    const card = normalizeScryfallCard(raw)
    await this.cacheNormalizedCard(card, cacheKey)
    return card
  }

  /**
   * Resolves parsed deck lines in batches of up to 75 via POST /cards/collection,
   * using the 24h cache first and falling back to /cards/named?fuzzy for misses.
   */
  async resolveDeckLines(
    lines: ParsedDeckLine[],
    onProgress?: (completed: number, total: number) => void,
  ): Promise<ResolveBatchResult> {
    const total = lines.length
    const resolvedByIndex = new Map<number, NormalizedScryfallCard>()
    const pendingIndexes: number[] = []
    let completed = 0

    // 1. Check 24h local cache first
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const cached = await this.cache.get<NormalizedScryfallCard>(
        lineCacheKey(line),
        this.cacheTtlMs,
      )
      if (cached) {
        resolvedByIndex.set(i, cached)
        completed++
      } else {
        pendingIndexes.push(i)
      }
    }
    onProgress?.(completed, total)

    // 2. Batch unresolved lines in chunks of 75 via POST /cards/collection
    const fallbackIndexes: number[] = []

    for (let offset = 0; offset < pendingIndexes.length; offset += SCRYFALL_COLLECTION_BATCH_SIZE) {
      const chunkIndexes = pendingIndexes.slice(offset, offset + SCRYFALL_COLLECTION_BATCH_SIZE)
      const identifiers: ScryfallCollectionIdentifier[] = chunkIndexes.map((idx) => {
        const line = lines[idx]
        if (line.setCode && line.collectorNumber) {
          return { set: line.setCode.toLowerCase(), collector_number: line.collectorNumber }
        }
        if (line.setCode) {
          return { name: line.name, set: line.setCode.toLowerCase() }
        }
        return { name: line.name }
      })

      const response = await this.requestJson<{
        data?: RawScryfallCard[]
        not_found?: ScryfallCollectionIdentifier[]
      }>(`${SCRYFALL_API_BASE}/cards/collection`, {
        method: 'POST',
        body: JSON.stringify({ identifiers }),
      })

      const returnedCards = (response?.data ?? []).map(normalizeScryfallCard)
      const byPrint = new Map<string, NormalizedScryfallCard>()
      const byName = new Map<string, NormalizedScryfallCard>()

      for (const card of returnedCards) {
        byPrint.set(`${card.setCode}:${card.collectorNumber.toLowerCase()}`, card)
        byName.set(normalizeNameKey(card.name), card)
        if (card.name.includes(' // ')) {
          const front = card.name.split(' // ')[0]
          if (front) byName.set(normalizeNameKey(front), card)
        }
        await this.cacheNormalizedCard(card)
      }

      for (const idx of chunkIndexes) {
        const line = lines[idx]
        let match: NormalizedScryfallCard | undefined
        if (line.setCode && line.collectorNumber) {
          match = byPrint.get(`${line.setCode.toLowerCase()}:${line.collectorNumber.toLowerCase()}`)
        }
        if (!match) {
          match = byName.get(normalizeNameKey(line.name))
        }
        if (!match && line.name.includes(' // ')) {
          const front = line.name.split(' // ')[0]
          if (front) match = byName.get(normalizeNameKey(front))
        }

        if (match) {
          resolvedByIndex.set(idx, match)
          await this.cacheNormalizedCard(match, lineCacheKey(line))
          completed++
        } else {
          fallbackIndexes.push(idx)
        }
      }
      onProgress?.(completed, total)
    }

    // 3. Fallback fuzzy lookup for cards not matched by exact print/name
    const unmatched: ParsedDeckLine[] = []
    for (const idx of fallbackIndexes) {
      const line = lines[idx]
      try {
        const fuzzy = await this.fetchNamedFuzzy(line.name)
        if (fuzzy) {
          resolvedByIndex.set(idx, fuzzy)
          await this.cacheNormalizedCard(fuzzy, lineCacheKey(line))
        } else {
          unmatched.push(line)
        }
      } catch {
        unmatched.push(line)
      }
      completed++
      onProgress?.(completed, total)
    }

    const resolved: Array<{ line: ParsedDeckLine; card: NormalizedScryfallCard }> = []
    for (let i = 0; i < lines.length; i++) {
      const card = resolvedByIndex.get(i)
      if (card) {
        resolved.push({ line: lines[i], card })
      }
    }

    return { resolved, unmatched }
  }

  /**
   * Resolves all unique tokens created by cards in a deck (informational only).
   * Uses 24h local cache first and batches uncached lookups via POST /cards/collection (max 75).
   * Deduplicates identical tokens across printings by Scryfall oracle_id.
   */
  async resolveDeckTokens(
    cards: Array<{ scryfallId: string; name: string; isBasicLand?: boolean }>,
  ): Promise<DeckTokenEntry[]> {
    // 1. Deduplicate non-basic deck cards
    type SourceCard = {
      cacheKey: string
      scryfallId: string
      name: string
      isUuid: boolean
    }
    const uniqueCards = new Map<string, SourceCard>()
    for (const card of cards) {
      if (card.isBasicLand) continue
      const isUuid = UUID_REGEX.test(card.scryfallId)
      const cacheKey = isUuid
        ? `cardtokens:${card.scryfallId}`
        : `cardtokens:name:${normalizeNameKey(card.name)}`
      if (!uniqueCards.has(cacheKey)) {
        uniqueCards.set(cacheKey, {
          cacheKey,
          scryfallId: card.scryfallId,
          name: card.name,
          isUuid,
        })
      }
    }

    if (uniqueCards.size === 0) return []

    // 2. Check 24h cache for each card's related token refs
    const refsByCard = new Map<string, RelatedTokenRef[]>()
    const pendingCards: SourceCard[] = []

    for (const source of uniqueCards.values()) {
      const cached = await this.cache.get<RelatedTokenRef[]>(source.cacheKey, this.cacheTtlMs)
      if (cached !== null) {
        refsByCard.set(source.cacheKey, cached)
      } else {
        pendingCards.push(source)
      }
    }

    // 3. Batch-fetch uncached cards via POST /cards/collection (chunks of 75)
    for (let offset = 0; offset < pendingCards.length; offset += SCRYFALL_COLLECTION_BATCH_SIZE) {
      const chunk = pendingCards.slice(offset, offset + SCRYFALL_COLLECTION_BATCH_SIZE)
      const identifiers: ScryfallCollectionIdentifier[] = chunk.map((source) =>
        source.isUuid ? { id: source.scryfallId } : { name: source.name },
      )

      const response = await this.requestJson<{
        data?: RawScryfallCard[]
      }>(`${SCRYFALL_API_BASE}/cards/collection`, {
        method: 'POST',
        body: JSON.stringify({ identifiers }),
      })

      const byId = new Map<string, RawScryfallCard>()
      const byName = new Map<string, RawScryfallCard>()
      for (const raw of response?.data ?? []) {
        byId.set(raw.id, raw)
        byName.set(normalizeNameKey(raw.name), raw)
        if (raw.name.includes(' // ')) {
          const front = raw.name.split(' // ')[0]
          if (front) byName.set(normalizeNameKey(front), raw)
        }
      }

      for (const source of chunk) {
        const matched =
          (source.isUuid ? byId.get(source.scryfallId) : undefined) ??
          byName.get(normalizeNameKey(source.name)) ??
          (source.name.includes(' // ')
            ? byName.get(normalizeNameKey(source.name.split(' // ')[0] ?? ''))
            : undefined)

        const tokenRefs = matched ? extractTokenRefs(matched) : []
        refsByCard.set(source.cacheKey, tokenRefs)
        await this.cache.set(source.cacheKey, tokenRefs)
      }
    }

    // 4. Collect unique token Scryfall IDs and map tokenId -> creator card names
    const creatorsByTokenId = new Map<string, Set<string>>()
    const fallbackRefByTokenId = new Map<string, RelatedTokenRef>()

    for (const source of uniqueCards.values()) {
      const refs = refsByCard.get(source.cacheKey) ?? []
      for (const ref of refs) {
        fallbackRefByTokenId.set(ref.id, ref)
        const set = creatorsByTokenId.get(ref.id) ?? new Set<string>()
        set.add(source.name)
        creatorsByTokenId.set(ref.id, set)
      }
    }

    const allTokenIds = Array.from(creatorsByTokenId.keys())
    if (allTokenIds.length === 0) return []

    // 5. Resolve full token details (artwork, oracle_id, P/T, oracle text) with 24h cache
    const resolvedByTokenId = new Map<string, ResolvedTokenCard>()
    const pendingTokenIds: string[] = []

    for (const tokenId of allTokenIds) {
      const cached = await this.cache.get<ResolvedTokenCard>(
        `tokeninfo:${tokenId}`,
        this.cacheTtlMs,
      )
      if (cached) {
        resolvedByTokenId.set(tokenId, cached)
      } else if (UUID_REGEX.test(tokenId)) {
        pendingTokenIds.push(tokenId)
      }
    }

    for (let offset = 0; offset < pendingTokenIds.length; offset += SCRYFALL_COLLECTION_BATCH_SIZE) {
      const chunk = pendingTokenIds.slice(offset, offset + SCRYFALL_COLLECTION_BATCH_SIZE)
      const response = await this.requestJson<{
        data?: RawScryfallCard[]
      }>(`${SCRYFALL_API_BASE}/cards/collection`, {
        method: 'POST',
        body: JSON.stringify({ identifiers: chunk.map((id) => ({ id })) }),
      })

      for (const raw of response?.data ?? []) {
        const token = normalizeScryfallToken(raw)
        resolvedByTokenId.set(raw.id, token)
        await this.cache.set(`tokeninfo:${raw.id}`, token)
      }
    }

    // 6. Deduplicate identical tokens across sets by oracleId and merge creator lists
    const groupedByOracle = new Map<string, { token: ResolvedTokenCard; creators: Set<string> }>()

    for (const tokenId of allTokenIds) {
      const creators = creatorsByTokenId.get(tokenId) ?? new Set<string>()
      const fallback = fallbackRefByTokenId.get(tokenId)
      const token: ResolvedTokenCard = resolvedByTokenId.get(tokenId) ?? {
        scryfallId: tokenId,
        oracleId: `${(fallback?.name ?? tokenId).toLowerCase()}::${(fallback?.typeLine ?? 'Token').toLowerCase()}`,
        name: fallback?.name ?? 'Token',
        typeLine: fallback?.typeLine ?? 'Token',
        imageUri: '',
        colors: [],
        setCode: '',
        collectorNumber: '',
      }

      const existing = groupedByOracle.get(token.oracleId)
      if (existing) {
        // Prefer an entry that has artwork if the first one lacked it
        if (!existing.token.imageUri && token.imageUri) {
          existing.token = token
        }
        for (const creator of creators) {
          existing.creators.add(creator)
        }
      } else {
        groupedByOracle.set(token.oracleId, {
          token,
          creators: new Set(creators),
        })
      }
    }

    return Array.from(groupedByOracle.values())
      .map(({ token, creators }) => ({
        token,
        createdBy: Array.from(creators).sort((a, b) => a.localeCompare(b)),
      }))
      .sort((a, b) => {
        const byName = a.token.name.localeCompare(b.token.name)
        if (byName !== 0) return byName
        const ptA = a.token.power && a.token.toughness ? `${a.token.power}/${a.token.toughness}` : ''
        const ptB = b.token.power && b.token.toughness ? `${b.token.power}/${b.token.toughness}` : ''
        const byPt = ptA.localeCompare(ptB)
        if (byPt !== 0) return byPt
        return a.token.typeLine.localeCompare(b.token.typeLine)
      })
  }
}

export const scryfallClient = new ScryfallClient()
