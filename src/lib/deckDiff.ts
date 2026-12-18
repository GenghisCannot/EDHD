import { classifyPrimaryType } from './cardClassifier'
import type { Deck, DeckCard, NormalizedScryfallCard, ParsedDeckLine } from '../types/deck'

export type ResolvedImportEntry = {
  line: ParsedDeckLine
  card: NormalizedScryfallCard
}

export type DeckDiffSummary = {
  added: DeckCard[]
  cut: DeckCard[]
  quantityChanged: Array<{
    card: DeckCard
    previousQuantity: number
    nextQuantity: number
  }>
  unchangedCount: number
  nextCards: DeckCard[]
  nextCommanderIds: string[]
  hasChanges: boolean
}

/**
 * Computes a Smart Diff between an existing physical deck and an incoming parsed/resolved
 * decklist, preserving checkedCount for every unchanged card (by oracleId) so users only
 * need to pull cuts and sleeve additions instead of re-stocktaking all 100 cards.
 */
export function computeDeckDiff(
  existingDeck: Deck,
  resolvedEntries: ResolvedImportEntry[],
): DeckDiffSummary {
  // Collapse incoming entries by oracleId (summing quantities for repeated basics/copies)
  const incomingByOracle = new Map<
    string,
    {
      card: NormalizedScryfallCard
      quantity: number
      isCommander: boolean
      explicitPrinting: boolean
    }
  >()

  for (const { line, card } of resolvedEntries) {
    const existing = incomingByOracle.get(card.oracleId)
    const explicitPrinting = Boolean(line.setCode && line.collectorNumber)
    if (existing) {
      existing.quantity += line.quantity
      existing.isCommander = existing.isCommander || line.isCommander
      if (explicitPrinting) {
        existing.card = card
        existing.explicitPrinting = true
      }
    } else {
      incomingByOracle.set(card.oracleId, {
        card,
        quantity: line.quantity,
        isCommander: line.isCommander,
        explicitPrinting,
      })
    }
  }

  const existingByOracle = new Map<string, DeckCard>()
  for (const c of existingDeck.cards) {
    existingByOracle.set(c.oracleId, c)
  }

  const added: DeckCard[] = []
  const cut: DeckCard[] = []
  const quantityChanged: Array<{
    card: DeckCard
    previousQuantity: number
    nextQuantity: number
  }> = []
  let unchangedCount = 0

  const nextCards: DeckCard[] = []
  const nextCommanderIds: string[] = []
  const hasIncomingCommanders = Array.from(incomingByOracle.values()).some((v) => v.isCommander)

  for (const [oracleId, incoming] of incomingByOracle.entries()) {
    const prev = existingByOracle.get(oracleId)
    if (prev) {
      const wasCommander = existingDeck.commanderIds.includes(prev.id)
      const isCmdr =
        !prev.isBasicLand &&
        nextCommanderIds.length < 2 &&
        (hasIncomingCommanders ? incoming.isCommander : wasCommander)
      if (isCmdr) nextCommanderIds.push(prev.id)

      const nextQty = incoming.quantity
      const preservedChecked = Math.min(nextQty, prev.checkedCount)

      const updated: DeckCard = {
        ...prev,
        quantity: nextQty,
        checkedCount: preservedChecked,
        primaryType: isCmdr ? 'Commander' : classifyPrimaryType(prev.typeLine),
      }

      // Refresh cached USD price without altering physical printing unless explicitly specified
      if (incoming.card.priceUsd !== undefined) {
        updated.priceUsd = incoming.card.priceUsd
      }
      if (incoming.explicitPrinting) {
        updated.scryfallId = incoming.card.scryfallId
        updated.imageUri = incoming.card.imageUri
        updated.setCode = incoming.card.setCode
        updated.collectorNumber = incoming.card.collectorNumber
        if (incoming.card.backImageUri) {
          updated.backImageUri = incoming.card.backImageUri
        } else {
          delete updated.backImageUri
        }
      }

      nextCards.push(updated)
      if (prev.quantity !== nextQty) {
        quantityChanged.push({
          card: updated,
          previousQuantity: prev.quantity,
          nextQuantity: nextQty,
        })
      } else {
        unchangedCount++
      }
    } else {
      const id = crypto.randomUUID()
      const isCmdr = incoming.isCommander && !incoming.card.isBasicLand && nextCommanderIds.length < 2
      if (isCmdr) nextCommanderIds.push(id)

      const fresh: DeckCard = {
        id,
        oracleId: incoming.card.oracleId,
        scryfallId: incoming.card.scryfallId,
        name: incoming.card.name,
        typeLine: incoming.card.typeLine,
        primaryType: isCmdr ? 'Commander' : incoming.card.primaryType,
        isBasicLand: incoming.card.isBasicLand,
        quantity: incoming.quantity,
        checkedCount: 0,
        imageUri: incoming.card.imageUri,
        setCode: incoming.card.setCode,
        collectorNumber: incoming.card.collectorNumber,
      }
      if (incoming.card.backImageUri) {
        fresh.backImageUri = incoming.card.backImageUri
      }
      if (incoming.card.priceUsd !== undefined) {
        fresh.priceUsd = incoming.card.priceUsd
      }

      added.push(fresh)
      nextCards.push(fresh)
    }
  }

  for (const prev of existingDeck.cards) {
    if (!incomingByOracle.has(prev.oracleId)) {
      cut.push(prev)
    }
  }

  added.sort((a, b) => a.name.localeCompare(b.name))
  cut.sort((a, b) => a.name.localeCompare(b.name))
  quantityChanged.sort((a, b) => a.card.name.localeCompare(b.card.name))

  return {
    added,
    cut,
    quantityChanged,
    unchangedCount,
    nextCards,
    nextCommanderIds,
    hasChanges: added.length > 0 || cut.length > 0 || quantityChanged.length > 0,
  }
}
