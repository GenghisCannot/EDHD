import {
  STAPLE_BINDER_DECK_ID,
  type Deck,
  type DeckCard,
  type DeckStatus,
} from '../types/deck'

export type SleeveMatchStatus =
  | { kind: 'same'; label: string }
  | { kind: 'resleeve'; label: string }
  | { kind: 'unknown'; label: string }

export function getSleeveMatchStatus(
  fromSleeve?: string,
  toSleeve?: string,
  fromIsBinder?: boolean,
): SleeveMatchStatus {
  if (fromIsBinder) {
    return toSleeve?.trim()
      ? { kind: 'resleeve', label: `SLEEVE (${toSleeve.trim()})` }
      : { kind: 'unknown', label: '' }
  }
  const a = fromSleeve?.trim()
  const b = toSleeve?.trim()
  if (!a || !b) return { kind: 'unknown', label: '' }
  if (a.toLowerCase() === b.toLowerCase()) {
    return { kind: 'same', label: 'SAME SLEEVE — DIRECT SWAP' }
  }
  return { kind: 'resleeve', label: `RE-SLEEVE (${a} → ${b})` }
}

export function formatUsd(priceUsd?: number): string | null {
  if (priceUsd === undefined || !Number.isFinite(priceUsd) || priceUsd <= 0) return null
  return priceUsd >= 100 ? `$${Math.round(priceUsd)}` : `$${priceUsd.toFixed(2)}`
}

export type SharedCardPlacement = {
  deckId: string
  deckName: string
  deckStatus: DeckStatus
  isBinder: boolean
  playTonight: boolean
  sleeveColor?: string
  cardId: string
  quantity: number
  checkedCount: number
  setCode: string
  collectorNumber: string
  scryfallId: string
  imageUri: string
  backImageUri?: string
  priceUsd?: number
}

export type SharedCardGroup = {
  oracleId: string
  name: string
  typeLine: string
  imageUri: string
  backImageUri?: string
  priceUsd?: number
  placements: SharedCardPlacement[]
  totalNeeded: number
  totalCheckedIn: number
}

export type PrepPullItem = {
  oracleId: string
  cardName: string
  imageUri: string
  backImageUri?: string
  priceUsd?: number
  targetCardId: string
  neededCount: number
  sources: Array<{
    deckId: string
    deckName: string
    deckStatus: DeckStatus
    isBinder: boolean
    sleeveColor?: string
    cardId: string
    availableCount: number
    setCode: string
    collectorNumber: string
    scryfallId: string
    imageUri: string
    backImageUri?: string
    sleeveMatch: SleeveMatchStatus
  }>
}

function sourceDonorPriority(p: { isBinder: boolean; deckStatus: DeckStatus; playTonight?: boolean }): number {
  if (p.isBinder) return 0 // Staple Binder first!
  if (p.deckStatus === 'inactive') return 1 // Shelved inactive decks second
  if (!p.playTonight) return 2 // Active reserve (not playing tonight) third
  return 3 // Nominated for tonight last
}

/**
 * Builds cross-deck shared card groups keyed by oracleId, excluding basic lands.
 * Includes the virtual Staple Binder if it shares a card with a deck.
 */
export function buildSharedCardGroups(
  decks: Deck[],
  options: { activeOnly?: boolean } = {},
): SharedCardGroup[] {
  const filteredDecks = options.activeOnly
    ? decks.filter((d) => d.status === 'active' || d.isBinder)
    : decks
  const byOracle = new Map<string, SharedCardGroup>()

  for (const deck of filteredDecks) {
    for (const card of deck.cards) {
      if (card.isBasicLand) continue

      const existing = byOracle.get(card.oracleId)
      const placement: SharedCardPlacement = {
        deckId: deck.id,
        deckName: deck.name,
        deckStatus: deck.status,
        isBinder: Boolean(deck.isBinder),
        playTonight: Boolean(deck.playTonight),
        sleeveColor: deck.sleeveColor,
        cardId: card.id,
        quantity: card.quantity,
        checkedCount: card.checkedCount,
        setCode: card.setCode,
        collectorNumber: card.collectorNumber,
        scryfallId: card.scryfallId,
        imageUri: card.imageUri,
        backImageUri: card.backImageUri,
        priceUsd: card.priceUsd,
      }

      if (existing) {
        existing.placements.push(placement)
        if (!deck.isBinder) {
          existing.totalNeeded += card.quantity
        }
        existing.totalCheckedIn += card.checkedCount
        if (card.priceUsd !== undefined && (existing.priceUsd === undefined || card.priceUsd > existing.priceUsd)) {
          existing.priceUsd = card.priceUsd
        }
      } else {
        byOracle.set(card.oracleId, {
          oracleId: card.oracleId,
          name: card.name,
          typeLine: card.typeLine,
          imageUri: card.imageUri,
          backImageUri: card.backImageUri,
          priceUsd: card.priceUsd,
          placements: [placement],
          totalNeeded: deck.isBinder ? 0 : card.quantity,
          totalCheckedIn: card.checkedCount,
        })
      }
    }
  }

  return Array.from(byOracle.values())
    .filter((group) => {
      const uniqueDeckIds = new Set(group.placements.map((p) => p.deckId))
      return uniqueDeckIds.size >= 2
    })
    .map((group) => ({
      ...group,
      placements: [...group.placements].sort((a, b) => {
        if (b.checkedCount !== a.checkedCount) return b.checkedCount - a.checkedCount
        if (a.isBinder !== b.isBinder) return a.isBinder ? -1 : 1
        if (a.deckStatus !== b.deckStatus) return a.deckStatus === 'active' ? -1 : 1
        return a.deckName.localeCompare(b.deckName)
      }),
    }))
    .sort((a, b) => {
      if (b.placements.length !== a.placements.length) {
        return b.placements.length - a.placements.length
      }
      return a.name.localeCompare(b.name)
    })
}

/**
 * Estimates total USD saved by sharing physical staples across multiple decks instead
 * of buying duplicate copies for every deck slot.
 */
export function computeSharingSavings(groups: SharedCardGroup[]): {
  savedUsd: number
  sharedDuplicateSlots: number
  pricedSharedCount: number
} {
  let savedUsd = 0
  let sharedDuplicateSlots = 0
  let pricedSharedCount = 0

  for (const g of groups) {
    const deckSlots = g.placements
      .filter((p) => !p.isBinder)
      .reduce((sum, p) => sum + p.quantity, 0)
    const avoidedDuplicates = Math.max(0, deckSlots - Math.max(1, g.totalCheckedIn))
    if (avoidedDuplicates > 0) {
      sharedDuplicateSlots += avoidedDuplicates
      if (g.priceUsd !== undefined && g.priceUsd > 0) {
        savedUsd += g.priceUsd * avoidedDuplicates
        pricedSharedCount++
      }
    }
  }

  return {
    savedUsd: Math.round(savedUsd * 100) / 100,
    sharedDuplicateSlots,
    pricedSharedCount,
  }
}

/**
 * Returns a lookup map from oracleId -> other decks (including Staple Binder) containing that non-basic card.
 */
export function buildSharedLookupForDeck(
  decks: Deck[],
  currentDeckId: string,
): Map<string, SharedCardPlacement[]> {
  const map = new Map<string, SharedCardPlacement[]>()
  for (const deck of decks) {
    if (deck.id === currentDeckId) continue
    for (const card of deck.cards) {
      if (card.isBasicLand) continue
      const list = map.get(card.oracleId) ?? []
      list.push({
        deckId: deck.id,
        deckName: deck.name,
        deckStatus: deck.status,
        isBinder: Boolean(deck.isBinder),
        playTonight: Boolean(deck.playTonight),
        sleeveColor: deck.sleeveColor,
        cardId: card.id,
        quantity: card.quantity,
        checkedCount: card.checkedCount,
        setCode: card.setCode,
        collectorNumber: card.collectorNumber,
        scryfallId: card.scryfallId,
        imageUri: card.imageUri,
        backImageUri: card.backImageUri,
        priceUsd: card.priceUsd,
      })
      map.set(card.oracleId, list)
    }
  }
  return map
}

/**
 * Finds all decks currently containing a given oracleId (useful for duplicate warnings on add/import).
 */
export function findDecksContainingOracleId(
  decks: Deck[],
  oracleId: string,
  excludeDeckId?: string,
): Array<{
  deckId: string
  deckName: string
  deckStatus: DeckStatus
  isBinder: boolean
  checkedCount: number
  quantity: number
}> {
  const matches: Array<{
    deckId: string
    deckName: string
    deckStatus: DeckStatus
    isBinder: boolean
    checkedCount: number
    quantity: number
  }> = []

  for (const deck of decks) {
    if (excludeDeckId && deck.id === excludeDeckId) continue
    const card = deck.cards.find((c) => c.oracleId === oracleId && !c.isBasicLand)
    if (card) {
      matches.push({
        deckId: deck.id,
        deckName: deck.name,
        deckStatus: deck.status,
        isBinder: Boolean(deck.isBinder),
        checkedCount: card.checkedCount,
        quantity: card.quantity,
      })
    }
  }
  return matches
}

/**
 * Generates a "Prep Deck for Game Night" pull-list: every missing non-basic card
 * in targetDeckId that is physically checked in (checkedCount > 0) in another deck or Staple Binder.
 * Prioritizes pulling from Staple Binder -> Inactive -> Active Reserve -> Playing Tonight.
 */
export function buildPrepPullList(decks: Deck[], targetDeckId: string): PrepPullItem[] {
  const targetDeck = decks.find((d) => d.id === targetDeckId)
  if (!targetDeck) return []

  const otherByOracle = buildSharedLookupForDeck(decks, targetDeckId)
  const items: PrepPullItem[] = []

  for (const card of targetDeck.cards) {
    if (card.isBasicLand) continue
    const missing = card.quantity - card.checkedCount
    if (missing <= 0) continue

    const candidates = (otherByOracle.get(card.oracleId) ?? [])
      .filter((p) => p.checkedCount > 0)
      .sort((a, b) => {
        const pa = sourceDonorPriority(a)
        const pb = sourceDonorPriority(b)
        if (pa !== pb) return pa - pb
        return a.deckName.localeCompare(b.deckName)
      })

    if (candidates.length === 0) continue

    const bestPrice =
      card.priceUsd ?? candidates.find((c) => c.priceUsd !== undefined)?.priceUsd

    items.push({
      oracleId: card.oracleId,
      cardName: card.name,
      imageUri: card.imageUri,
      backImageUri: card.backImageUri,
      priceUsd: bestPrice,
      targetCardId: card.id,
      neededCount: missing,
      sources: candidates.map((p) => ({
        deckId: p.deckId,
        deckName: p.deckName,
        deckStatus: p.deckStatus,
        isBinder: p.isBinder,
        sleeveColor: p.sleeveColor,
        cardId: p.cardId,
        availableCount: p.checkedCount,
        setCode: p.setCode,
        collectorNumber: p.collectorNumber,
        scryfallId: p.scryfallId,
        imageUri: p.imageUri,
        backImageUri: p.backImageUri,
        sleeveMatch: getSleeveMatchStatus(p.sleeveColor, targetDeck.sleeveColor, p.isBinder),
      })),
    })
  }

  return items.sort((a, b) => {
    const aSource = a.sources[0]?.deckName ?? ''
    const bSource = b.sources[0]?.deckName ?? ''
    if (aSource !== bSource) return aSource.localeCompare(bSource)
    return (b.priceUsd ?? -1) - (a.priceUsd ?? -1) || a.cardName.localeCompare(b.cardName)
  })
}

export type TransferPhysicalCopyParams = {
  fromDeckId: string
  fromCardId: string
  toDeckId: string
  toCardId: string
  syncPrinting?: boolean
  nowIso?: string
}

/**
 * Pure state transition that moves 1 physical copy of a shared card from source deck
 * (decrementing checkedCount) to destination deck (incrementing checkedCount).
 * Automatically removes depleted entries from the virtual Staple Binder.
 */
export function transferPhysicalCopy(
  decks: Deck[],
  params: TransferPhysicalCopyParams,
): { decks: Deck[]; updatedDeckIds: [string, string] } | null {
  const {
    fromDeckId,
    fromCardId,
    toDeckId,
    toCardId,
    syncPrinting = true,
    nowIso = new Date().toISOString(),
  } = params

  if (fromDeckId === toDeckId) return null

  const sourceDeck = decks.find((d) => d.id === fromDeckId)
  const targetDeck = decks.find((d) => d.id === toDeckId)
  if (!sourceDeck || !targetDeck) return null

  const sourceCard = sourceDeck.cards.find((c) => c.id === fromCardId)
  const targetCard = targetDeck.cards.find((c) => c.id === toCardId)
  if (!sourceCard || !targetCard) return null
  if (sourceCard.checkedCount <= 0) return null
  if (targetCard.checkedCount >= targetCard.quantity) return null

  const nextDecks = decks.map((deck) => {
    if (deck.id === fromDeckId) {
      const nextCards = deck.cards
        .map((c) => {
          if (c.id !== fromCardId) return c
          const nextChecked = Math.max(0, c.checkedCount - 1)
          if (deck.isBinder) {
            return { ...c, checkedCount: nextChecked, quantity: nextChecked }
          }
          return { ...c, checkedCount: nextChecked }
        })
        .filter((c) => !(deck.isBinder && c.checkedCount <= 0))

      return {
        ...deck,
        updatedAt: nowIso,
        cards: nextCards,
      }
    }
    if (deck.id === toDeckId) {
      return {
        ...deck,
        updatedAt: nowIso,
        cards: deck.cards.map((c) => {
          if (c.id !== toCardId) return c
          const updated: DeckCard = {
            ...c,
            checkedCount: Math.min(c.quantity, c.checkedCount + 1),
          }
          if (syncPrinting) {
            updated.scryfallId = sourceCard.scryfallId
            updated.imageUri = sourceCard.imageUri
            updated.setCode = sourceCard.setCode
            updated.collectorNumber = sourceCard.collectorNumber
            if (sourceCard.backImageUri) {
              updated.backImageUri = sourceCard.backImageUri
            } else {
              delete updated.backImageUri
            }
            if (sourceCard.priceUsd !== undefined) {
              updated.priceUsd = sourceCard.priceUsd
            }
          }
          return updated
        }),
      }
    }
    return deck
  })

  return { decks: nextDecks, updatedDeckIds: [fromDeckId, toDeckId] }
}

/**
 * Executes multiple physical card transfers atomically across decks.
 */
export function executeBatchTransfers(
  decks: Deck[],
  transfers: Array<{
    fromDeckId: string
    fromCardId: string
    toDeckId: string
    toCardId: string
  }>,
  nowIso = new Date().toISOString(),
): { decks: Deck[]; updatedDeckIds: string[]; transferredCount: number } {
  let working = decks
  const touched = new Set<string>()
  let count = 0

  for (const t of transfers) {
    const res = transferPhysicalCopy(working, { ...t, syncPrinting: true, nowIso })
    if (res) {
      working = res.decks
      touched.add(res.updatedDeckIds[0])
      touched.add(res.updatedDeckIds[1])
      count++
    }
  }

  return {
    decks: working,
    updatedDeckIds: Array.from(touched),
    transferredCount: count,
  }
}

/**
 * Stows 1 physical copy of a card from a deck into the virtual Staple Binder
 * (auto-creating the Staple Binder deck if it does not yet exist).
 */
export function stowCardInBinder(
  decks: Deck[],
  params: { fromDeckId: string; fromCardId: string; nowIso?: string },
): { decks: Deck[]; updatedDeckIds: string[] } | null {
  const { fromDeckId, fromCardId, nowIso = new Date().toISOString() } = params
  if (fromDeckId === STAPLE_BINDER_DECK_ID) return null

  const sourceDeck = decks.find((d) => d.id === fromDeckId)
  if (!sourceDeck) return null
  const sourceCard = sourceDeck.cards.find((c) => c.id === fromCardId)
  if (!sourceCard || sourceCard.checkedCount <= 0) return null

  const existingBinder = decks.find((d) => d.isBinder || d.id === STAPLE_BINDER_DECK_ID)
  const binder: Deck = existingBinder ?? {
    id: STAPLE_BINDER_DECK_ID,
    name: 'Staple Binder',
    status: 'inactive',
    isBinder: true,
    commanderIds: [],
    cards: [],
    lastStocktakedAt: nowIso,
    updatedAt: nowIso,
  }

  const matchingBinderCard = binder.cards.find((c) => c.oracleId === sourceCard.oracleId)
  const nextBinderCards: DeckCard[] = matchingBinderCard
    ? binder.cards.map((c) =>
        c.id === matchingBinderCard.id
          ? {
              ...c,
              quantity: c.quantity + 1,
              checkedCount: c.checkedCount + 1,
              scryfallId: sourceCard.scryfallId,
              imageUri: sourceCard.imageUri,
              setCode: sourceCard.setCode,
              collectorNumber: sourceCard.collectorNumber,
              ...(sourceCard.backImageUri ? { backImageUri: sourceCard.backImageUri } : {}),
              ...(sourceCard.priceUsd !== undefined ? { priceUsd: sourceCard.priceUsd } : {}),
            }
          : c,
      )
    : [
        ...binder.cards,
        {
          ...sourceCard,
          id: crypto.randomUUID(),
          quantity: 1,
          checkedCount: 1,
        },
      ]

  const updatedBinder: Deck = {
    ...binder,
    isBinder: true,
    status: 'inactive',
    updatedAt: nowIso,
    cards: nextBinderCards,
  }

  const nextDecks = decks.map((d) => {
    if (d.id === fromDeckId) {
      return {
        ...d,
        updatedAt: nowIso,
        cards: d.cards.map((c) =>
          c.id === fromCardId ? { ...c, checkedCount: Math.max(0, c.checkedCount - 1) } : c,
        ),
      }
    }
    if (d.id === updatedBinder.id) {
      return updatedBinder
    }
    return d
  })

  if (!existingBinder) {
    nextDecks.push(updatedBinder)
  }

  return {
    decks: nextDecks,
    updatedDeckIds: [fromDeckId, updatedBinder.id],
  }
}

/**
 * Adds already-cut physical cards directly into the virtual Staple Binder (used by Smart Diff).
 */
export function addCardsToBinder(
  decks: Deck[],
  cardsToStow: DeckCard[],
  nowIso = new Date().toISOString(),
): { decks: Deck[]; binderId: string } | null {
  const valid = cardsToStow.filter((c) => !c.isBasicLand && c.checkedCount > 0)
  if (valid.length === 0) return null

  const existingBinder = decks.find((d) => d.isBinder || d.id === STAPLE_BINDER_DECK_ID)
  const binder: Deck = existingBinder ?? {
    id: STAPLE_BINDER_DECK_ID,
    name: 'Staple Binder',
    status: 'inactive',
    isBinder: true,
    commanderIds: [],
    cards: [],
    lastStocktakedAt: nowIso,
    updatedAt: nowIso,
  }

  const nextCards = [...binder.cards]
  for (const incoming of valid) {
    const idx = nextCards.findIndex((c) => c.oracleId === incoming.oracleId)
    if (idx >= 0) {
      const cur = nextCards[idx]
      nextCards[idx] = {
        ...cur,
        quantity: cur.quantity + incoming.checkedCount,
        checkedCount: cur.checkedCount + incoming.checkedCount,
      }
    } else {
      nextCards.push({
        ...incoming,
        id: crypto.randomUUID(),
        quantity: incoming.checkedCount,
        checkedCount: incoming.checkedCount,
      })
    }
  }

  const updatedBinder: Deck = {
    ...binder,
    isBinder: true,
    status: 'inactive',
    updatedAt: nowIso,
    cards: nextCards,
  }

  const nextDecks = existingBinder
    ? decks.map((d) => (d.id === updatedBinder.id ? updatedBinder : d))
    : [...decks, updatedBinder]

  return { decks: nextDecks, binderId: updatedBinder.id }
}

export function getDeckCardCounts(deck: Deck): { total: number; checked: number; missing: number } {
  let total = 0
  let checked = 0
  for (const card of deck.cards) {
    total += card.quantity
    checked += Math.min(card.quantity, Math.max(0, card.checkedCount))
  }
  return { total, checked, missing: Math.max(0, total - checked) }
}

export type MissingCardProvenance = {
  card: DeckCard
  missingCount: number
  bestSource: SharedCardPlacement | null
  allSources: SharedCardPlacement[]
  sleeveMatch: SleeveMatchStatus
}

export type DeckReadiness = {
  total: number
  checked: number
  missing: number
  isPlayReady: boolean
  isListEditedSinceTally: boolean
  isTallyStaleAge: boolean
  missingItems: MissingCardProvenance[]
  reclaimableItems: MissingCardProvenance[]
}

const STALE_TALLY_DAYS = 30

/**
 * Evaluates whether a deck is physically Play-Ready, whether its list was edited since
 * last stocktake, and exactly which other deck/binder holds each missing staple.
 */
export function getDeckReadiness(
  deck: Deck,
  allDecks: Deck[],
  nowMs = Date.now(),
): DeckReadiness {
  const { total, checked, missing } = getDeckCardCounts(deck)
  const sharedLookup = buildSharedLookupForDeck(allDecks, deck.id)

  const missingItems: MissingCardProvenance[] = []

  for (const card of deck.cards) {
    const missingCount = Math.max(0, card.quantity - card.checkedCount)
    if (missingCount <= 0) continue

    const allSources = card.isBasicLand
      ? []
      : (sharedLookup.get(card.oracleId) ?? [])
          .filter((p) => p.checkedCount > 0)
          .sort((a, b) => {
            const pa = sourceDonorPriority(a)
            const pb = sourceDonorPriority(b)
            if (pa !== pb) return pa - pb
            return a.deckName.localeCompare(b.deckName)
          })

    const bestSource = allSources[0] ?? null
    missingItems.push({
      card,
      missingCount,
      bestSource,
      allSources,
      sleeveMatch: bestSource
        ? getSleeveMatchStatus(bestSource.sleeveColor, deck.sleeveColor, bestSource.isBinder)
        : { kind: 'unknown', label: '' },
    })
  }

  missingItems.sort(
    (a, b) =>
      (b.card.priceUsd ?? -1) - (a.card.priceUsd ?? -1) ||
      a.card.name.localeCompare(b.card.name),
  )

  const isListEditedSinceTally = Boolean(
    deck.listEditedAt && deck.lastStocktakedAt && deck.listEditedAt > deck.lastStocktakedAt,
  )

  const isTallyStaleAge = Boolean(
    deck.lastStocktakedAt &&
      nowMs - new Date(deck.lastStocktakedAt).getTime() > STALE_TALLY_DAYS * 24 * 60 * 60 * 1000,
  )

  return {
    total,
    checked,
    missing,
    isPlayReady: total > 0 && missing === 0,
    isListEditedSinceTally,
    isTallyStaleAge,
    missingItems,
    reclaimableItems: missingItems.filter((item) => item.bestSource !== null),
  }
}

export type GameNightConflict = {
  oracleId: string
  cardName: string
  imageUri: string
  priceUsd?: number
  totalNeededTonight: number
  totalPhysicalOwned: number
  decksWanting: Array<{
    deckId: string
    deckName: string
    cardId: string
    checkedCount: number
    quantity: number
  }>
}

export type GameNightPullEntry = {
  oracleId: string
  cardName: string
  imageUri: string
  priceUsd?: number
  fromDeckId: string
  fromDeckName: string
  fromDeckStatus: DeckStatus
  fromIsBinder: boolean
  fromCardId: string
  fromSetCode: string
  fromCollectorNumber: string
  toDeckId: string
  toDeckName: string
  toCardId: string
  sleeveMatch: SleeveMatchStatus
}

export type GameNightSourceBoxGroup = {
  sourceDeckId: string
  sourceDeckName: string
  sourceStatus: DeckStatus
  isBinder: boolean
  sleeveColor?: string
  pulls: GameNightPullEntry[]
}

export type GameNightPlan = {
  nominatedDecks: Deck[]
  conflicts: GameNightConflict[]
  pullsBySourceBox: GameNightSourceBoxGroup[]
  totalPullCount: number
}

/**
 * Builds a unified Game Night Bag plan across all nominated decks (playTonight === true):
 * 1) Detects staple conflicts between nominated decks where owned physical copies < needed slots.
 * 2) Generates a single non-overlapping Pull Manifest from all non-nominated boxes
 *    (Staple Binder -> Inactive -> Active Reserve), grouped by source deck box.
 */
export function buildGameNightPlan(decks: Deck[]): GameNightPlan {
  const nominatedDecks = decks.filter((d) => !d.isBinder && d.playTonight === true)
  if (nominatedDecks.length === 0) {
    return { nominatedDecks: [], conflicts: [], pullsBySourceBox: [], totalPullCount: 0 }
  }

  const nominatedIds = new Set(nominatedDecks.map((d) => d.id))
  const donorDecks = decks
    .filter((d) => !nominatedIds.has(d.id))
    .sort((a, b) => {
      const pa = sourceDonorPriority({
        isBinder: Boolean(a.isBinder),
        deckStatus: a.status,
        playTonight: false,
      })
      const pb = sourceDonorPriority({
        isBinder: Boolean(b.isBinder),
        deckStatus: b.status,
        playTonight: false,
      })
      if (pa !== pb) return pa - pb
      return a.name.localeCompare(b.name)
    })

  // Count total physical copies owned across ALL decks/binder per oracleId
  const ownedByOracle = new Map<string, number>()
  for (const deck of decks) {
    for (const card of deck.cards) {
      if (card.isBasicLand) continue
      ownedByOracle.set(card.oracleId, (ownedByOracle.get(card.oracleId) ?? 0) + card.checkedCount)
    }
  }

  // Detect conflicts between nominated decks
  const wantedTonightByOracle = new Map<
    string,
    {
      cardName: string
      imageUri: string
      priceUsd?: number
      totalNeeded: number
      decksWanting: GameNightConflict['decksWanting']
    }
  >()

  for (const deck of nominatedDecks) {
    for (const card of deck.cards) {
      if (card.isBasicLand) continue
      const cur = wantedTonightByOracle.get(card.oracleId)
      const entry = {
        deckId: deck.id,
        deckName: deck.name,
        cardId: card.id,
        checkedCount: card.checkedCount,
        quantity: card.quantity,
      }
      if (cur) {
        cur.totalNeeded += card.quantity
        cur.decksWanting.push(entry)
        if (card.priceUsd !== undefined && (cur.priceUsd === undefined || card.priceUsd > cur.priceUsd)) {
          cur.priceUsd = card.priceUsd
        }
      } else {
        wantedTonightByOracle.set(card.oracleId, {
          cardName: card.name,
          imageUri: card.imageUri,
          priceUsd: card.priceUsd,
          totalNeeded: card.quantity,
          decksWanting: [entry],
        })
      }
    }
  }

  const conflicts: GameNightConflict[] = []
  for (const [oracleId, info] of wantedTonightByOracle.entries()) {
    if (info.decksWanting.length < 2) continue
    const totalOwned = ownedByOracle.get(oracleId) ?? 0
    if (totalOwned < info.totalNeeded) {
      conflicts.push({
        oracleId,
        cardName: info.cardName,
        imageUri: info.imageUri,
        priceUsd: info.priceUsd,
        totalNeededTonight: info.totalNeeded,
        totalPhysicalOwned: totalOwned,
        decksWanting: info.decksWanting,
      })
    }
  }
  conflicts.sort((a, b) => (b.priceUsd ?? -1) - (a.priceUsd ?? -1) || a.cardName.localeCompare(b.cardName))

  // Build mutable pool of available donor copies so we never double-assign the same physical card
  const donorPoolByOracle = new Map<
    string,
    Array<{ deck: Deck; card: DeckCard; remaining: number }>
  >()
  for (const donor of donorDecks) {
    for (const card of donor.cards) {
      if (card.isBasicLand || card.checkedCount <= 0) continue
      const list = donorPoolByOracle.get(card.oracleId) ?? []
      list.push({ deck: donor, card, remaining: card.checkedCount })
      donorPoolByOracle.set(card.oracleId, list)
    }
  }

  const pullsByBoxMap = new Map<string, GameNightSourceBoxGroup>()
  let totalPullCount = 0

  for (const target of nominatedDecks) {
    for (const card of target.cards) {
      if (card.isBasicLand) continue
      let missing = Math.max(0, card.quantity - card.checkedCount)
      if (missing <= 0) continue

      const pool = donorPoolByOracle.get(card.oracleId)
      if (!pool) continue

      for (const slot of pool) {
        if (missing <= 0) break
        if (slot.remaining <= 0) continue

        slot.remaining--
        missing--
        totalPullCount++

        const pull: GameNightPullEntry = {
          oracleId: card.oracleId,
          cardName: card.name,
          imageUri: card.imageUri,
          priceUsd: card.priceUsd ?? slot.card.priceUsd,
          fromDeckId: slot.deck.id,
          fromDeckName: slot.deck.name,
          fromDeckStatus: slot.deck.status,
          fromIsBinder: Boolean(slot.deck.isBinder),
          fromCardId: slot.card.id,
          fromSetCode: slot.card.setCode,
          fromCollectorNumber: slot.card.collectorNumber,
          toDeckId: target.id,
          toDeckName: target.name,
          toCardId: card.id,
          sleeveMatch: getSleeveMatchStatus(
            slot.deck.sleeveColor,
            target.sleeveColor,
            slot.deck.isBinder,
          ),
        }

        const existingGroup = pullsByBoxMap.get(slot.deck.id)
        if (existingGroup) {
          existingGroup.pulls.push(pull)
        } else {
          pullsByBoxMap.set(slot.deck.id, {
            sourceDeckId: slot.deck.id,
            sourceDeckName: slot.deck.name,
            sourceStatus: slot.deck.status,
            isBinder: Boolean(slot.deck.isBinder),
            sleeveColor: slot.deck.sleeveColor,
            pulls: [pull],
          })
        }
      }
    }
  }

  const pullsBySourceBox = Array.from(pullsByBoxMap.values()).sort((a, b) => {
    const pa = sourceDonorPriority({
      isBinder: a.isBinder,
      deckStatus: a.sourceStatus,
      playTonight: false,
    })
    const pb = sourceDonorPriority({
      isBinder: b.isBinder,
      deckStatus: b.sourceStatus,
      playTonight: false,
    })
    if (pa !== pb) return pa - pb
    return b.pulls.length - a.pulls.length
  })

  for (const group of pullsBySourceBox) {
    group.pulls.sort(
      (a, b) => (b.priceUsd ?? -1) - (a.priceUsd ?? -1) || a.cardName.localeCompare(b.cardName),
    )
  }

  return {
    nominatedDecks,
    conflicts,
    pullsBySourceBox,
    totalPullCount,
  }
}

export type CannibalizeSource = {
  deckId: string
  deckName: string
  deckStatus: DeckStatus
  isBinder: boolean
  sleeveColor?: string
  cardId: string
  availableCount: number
  setCode: string
  collectorNumber: string
  scryfallId: string
  imageUri: string
  backImageUri?: string
  priceUsd?: number
  sleeveMatch: SleeveMatchStatus
}

export type ActiveDonorSummary = {
  deckId: string
  deckName: string
  sleeveColor?: string
  overlapCount: number
  isBestMatch: boolean
}

export type CannibalizeCardSlot = {
  targetCardId: string
  oracleId: string
  cardName: string
  imageUri: string
  backImageUri?: string
  priceUsd?: number
  activeSources: CannibalizeSource[]
  inactiveSources: CannibalizeSource[]
}

export type CannibalizePlan = {
  targetDeckId: string
  activeDonors: ActiveDonorSummary[]
  cardSlots: CannibalizeCardSlot[]
}

/**
 * Computes every missing non-basic card in targetDeckId that is physically checked in
 * inside other decks, ranking overlapping Active decks so the highest-overlap deck
 * is flagged as BEST MATCH.
 */
export function buildCannibalizePlan(decks: Deck[], targetDeckId: string): CannibalizePlan {
  const targetDeck = decks.find((d) => d.id === targetDeckId)
  if (!targetDeck) {
    return { targetDeckId, activeDonors: [], cardSlots: [] }
  }

  const otherByOracle = buildSharedLookupForDeck(decks, targetDeckId)
  const donorCounts = new Map<string, { deckName: string; sleeveColor?: string; count: number }>()
  const cardSlots: CannibalizeCardSlot[] = []

  for (const card of targetDeck.cards) {
    if (card.isBasicLand) continue
    if (card.checkedCount >= card.quantity) continue

    const placements = (otherByOracle.get(card.oracleId) ?? []).filter((p) => p.checkedCount > 0)
    if (placements.length === 0) continue

    const activeSources: CannibalizeSource[] = []
    const inactiveSources: CannibalizeSource[] = []

    for (const p of placements) {
      const src: CannibalizeSource = {
        deckId: p.deckId,
        deckName: p.deckName,
        deckStatus: p.deckStatus,
        isBinder: p.isBinder,
        sleeveColor: p.sleeveColor,
        cardId: p.cardId,
        availableCount: p.checkedCount,
        setCode: p.setCode,
        collectorNumber: p.collectorNumber,
        scryfallId: p.scryfallId,
        imageUri: p.imageUri,
        backImageUri: p.backImageUri,
        priceUsd: p.priceUsd,
        sleeveMatch: getSleeveMatchStatus(p.sleeveColor, targetDeck.sleeveColor, p.isBinder),
      }
      if (p.deckStatus === 'active' && !p.isBinder) {
        activeSources.push(src)
        const cur = donorCounts.get(p.deckId)
        if (cur) {
          cur.count++
        } else {
          donorCounts.set(p.deckId, {
            deckName: p.deckName,
            sleeveColor: p.sleeveColor,
            count: 1,
          })
        }
      } else {
        inactiveSources.push(src)
      }
    }

    activeSources.sort((a, b) => a.deckName.localeCompare(b.deckName))
    inactiveSources.sort((a, b) => (a.isBinder ? -1 : 1) - (b.isBinder ? -1 : 1) || a.deckName.localeCompare(b.deckName))

    cardSlots.push({
      targetCardId: card.id,
      oracleId: card.oracleId,
      cardName: card.name,
      imageUri: card.imageUri,
      backImageUri: card.backImageUri,
      priceUsd: card.priceUsd ?? placements.find((p) => p.priceUsd !== undefined)?.priceUsd,
      activeSources,
      inactiveSources,
    })
  }

  cardSlots.sort((a, b) => (b.priceUsd ?? -1) - (a.priceUsd ?? -1) || a.cardName.localeCompare(b.cardName))

  const sortedDonors = Array.from(donorCounts.entries())
    .map(([deckId, info]) => ({
      deckId,
      deckName: info.deckName,
      sleeveColor: info.sleeveColor,
      overlapCount: info.count,
      isBestMatch: false,
    }))
    .sort((a, b) => {
      if (b.overlapCount !== a.overlapCount) return b.overlapCount - a.overlapCount
      return a.deckName.localeCompare(b.deckName)
    })

  if (sortedDonors.length > 0) {
    sortedDonors[0].isBestMatch = true
  }

  return {
    targetDeckId,
    activeDonors: sortedDonors,
    cardSlots,
  }
}

export type ActivationTransferItem = {
  fromDeckId: string
  fromCardId: string
  toCardId: string
}

export type ExecuteActivationParams = {
  targetDeckId: string
  transfers: ActivationTransferItem[]
  shelveDonorDeckIds?: string[]
  nowIso?: string
}

/**
 * Atomically activates targetDeckId, executes all selected physical card transfers
 * (syncing printing metadata), and optionally shelves stripped donor decks.
 */
export function executeActivationAndCannibalize(
  decks: Deck[],
  params: ExecuteActivationParams,
): { decks: Deck[]; updatedDeckIds: string[]; transferredCount: number } | null {
  const {
    targetDeckId,
    transfers,
    shelveDonorDeckIds = [],
    nowIso = new Date().toISOString(),
  } = params

  if (!decks.some((d) => d.id === targetDeckId)) return null

  let workingDecks = decks
  const touchedIds = new Set<string>([targetDeckId])
  let transferredCount = 0

  for (const t of transfers) {
    const res = transferPhysicalCopy(workingDecks, {
      fromDeckId: t.fromDeckId,
      fromCardId: t.fromCardId,
      toDeckId: targetDeckId,
      toCardId: t.toCardId,
      syncPrinting: true,
      nowIso,
    })
    if (res) {
      workingDecks = res.decks
      touchedIds.add(t.fromDeckId)
      touchedIds.add(targetDeckId)
      transferredCount++
    }
  }

  const shelveSet = new Set(shelveDonorDeckIds.filter((id) => id !== targetDeckId))
  for (const id of shelveSet) touchedIds.add(id)

  const finalDecks = workingDecks.map((deck) => {
    if (deck.id === targetDeckId) {
      return { ...deck, status: 'active' as const, updatedAt: nowIso }
    }
    if (shelveSet.has(deck.id)) {
      return { ...deck, status: 'inactive' as const, playTonight: false, updatedAt: nowIso }
    }
    return deck
  })

  return {
    decks: finalDecks,
    updatedDeckIds: Array.from(touchedIds),
    transferredCount,
  }
}
