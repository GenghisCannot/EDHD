import type { Deck, DeckCard, DeckStatus } from '../types/deck'

export type SharedCardPlacement = {
  deckId: string
  deckName: string
  deckStatus: DeckStatus
  cardId: string
  quantity: number
  checkedCount: number
  setCode: string
  collectorNumber: string
  scryfallId: string
  imageUri: string
  backImageUri?: string
}

export type SharedCardGroup = {
  oracleId: string
  name: string
  typeLine: string
  imageUri: string
  backImageUri?: string
  placements: SharedCardPlacement[]
  totalNeeded: number
  totalCheckedIn: number
}

export type PrepPullItem = {
  oracleId: string
  cardName: string
  imageUri: string
  backImageUri?: string
  targetCardId: string
  neededCount: number
  sources: Array<{
    deckId: string
    deckName: string
    deckStatus: DeckStatus
    cardId: string
    availableCount: number
    setCode: string
    collectorNumber: string
    scryfallId: string
    imageUri: string
    backImageUri?: string
  }>
}

/**
 * Builds cross-deck shared card groups keyed by oracleId, excluding basic lands.
 */
export function buildSharedCardGroups(
  decks: Deck[],
  options: { activeOnly?: boolean } = {},
): SharedCardGroup[] {
  const filteredDecks = options.activeOnly ? decks.filter((d) => d.status === 'active') : decks
  const byOracle = new Map<string, SharedCardGroup>()

  for (const deck of filteredDecks) {
    for (const card of deck.cards) {
      if (card.isBasicLand) continue

      const existing = byOracle.get(card.oracleId)
      const placement: SharedCardPlacement = {
        deckId: deck.id,
        deckName: deck.name,
        deckStatus: deck.status,
        cardId: card.id,
        quantity: card.quantity,
        checkedCount: card.checkedCount,
        setCode: card.setCode,
        collectorNumber: card.collectorNumber,
        scryfallId: card.scryfallId,
        imageUri: card.imageUri,
        backImageUri: card.backImageUri,
      }

      if (existing) {
        existing.placements.push(placement)
        existing.totalNeeded += card.quantity
        existing.totalCheckedIn += card.checkedCount
      } else {
        byOracle.set(card.oracleId, {
          oracleId: card.oracleId,
          name: card.name,
          typeLine: card.typeLine,
          imageUri: card.imageUri,
          backImageUri: card.backImageUri,
          placements: [placement],
          totalNeeded: card.quantity,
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
 * Returns a lookup map from oracleId -> other decks containing that non-basic card.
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
        cardId: card.id,
        quantity: card.quantity,
        checkedCount: card.checkedCount,
        setCode: card.setCode,
        collectorNumber: card.collectorNumber,
        scryfallId: card.scryfallId,
        imageUri: card.imageUri,
        backImageUri: card.backImageUri,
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
): Array<{ deckId: string; deckName: string; deckStatus: DeckStatus; checkedCount: number; quantity: number }> {
  const matches: Array<{
    deckId: string
    deckName: string
    deckStatus: DeckStatus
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
        checkedCount: card.checkedCount,
        quantity: card.quantity,
      })
    }
  }
  return matches
}

/**
 * Generates a "Prep Deck for Game Night" pull-list: every missing non-basic card
 * in targetDeckId that is physically checked in (checkedCount > 0) in another deck.
 * Prioritizes pulling from inactive decks before active decks.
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
        // Prefer pulling from inactive decks first so active decks stay intact
        if (a.deckStatus !== b.deckStatus) {
          return a.deckStatus === 'inactive' ? -1 : 1
        }
        return a.deckName.localeCompare(b.deckName)
      })

    if (candidates.length === 0) continue

    items.push({
      oracleId: card.oracleId,
      cardName: card.name,
      imageUri: card.imageUri,
      backImageUri: card.backImageUri,
      targetCardId: card.id,
      neededCount: missing,
      sources: candidates.map((p) => ({
        deckId: p.deckId,
        deckName: p.deckName,
        deckStatus: p.deckStatus,
        cardId: p.cardId,
        availableCount: p.checkedCount,
        setCode: p.setCode,
        collectorNumber: p.collectorNumber,
        scryfallId: p.scryfallId,
        imageUri: p.imageUri,
        backImageUri: p.backImageUri,
      })),
    })
  }

  return items.sort((a, b) => {
    const aSource = a.sources[0]?.deckName ?? ''
    const bSource = b.sources[0]?.deckName ?? ''
    if (aSource !== bSource) return aSource.localeCompare(bSource)
    return a.cardName.localeCompare(b.cardName)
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
 * Optionally syncs exact printing metadata from source -> destination.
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
      return {
        ...deck,
        updatedAt: nowIso,
        cards: deck.cards.map((c) =>
          c.id === fromCardId ? { ...c, checkedCount: Math.max(0, c.checkedCount - 1) } : c,
        ),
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
          }
          return updated
        }),
      }
    }
    return deck
  })

  return { decks: nextDecks, updatedDeckIds: [fromDeckId, toDeckId] }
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
