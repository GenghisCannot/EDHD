import { classifyPrimaryType, isBasicLandTypeLine } from './cardClassifier'
import { CACHE_TTL_MS, getCachedValue, setCachedValue } from './localCache'
import type { NormalizedScryfallCard, ParsedDeckLine } from '../types/deck'

export const SCRYFALL_API_BASE = 'https://api.scryfall.com'
export const SCRYFALL_ACCEPT_HEADER = 'application/json;q=0.9,*/*;q=0.8'
export const SCRYFALL_MIN_SPACING_MS = 500 // max 2 requests / second
export const SCRYFALL_COLLECTION_BATCH_SIZE = 75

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
  image_uris?: ScryfallImageUris
}

export type RawScryfallCard = {
  id: string
  oracle_id?: string
  name: string
  type_line?: string
  image_uris?: ScryfallImageUris
  card_faces?: ScryfallCardFace[]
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
}

export const scryfallClient = new ScryfallClient()
