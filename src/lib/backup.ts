import { classifyPrimaryType, isBasicLandTypeLine } from './cardClassifier'
import type { BackupPayload, Deck, DeckCard, PrimaryType } from '../types/deck'

const VALID_PRIMARY_TYPES = new Set<PrimaryType>([
  'Commander',
  'Creature',
  'Instant',
  'Sorcery',
  'Artifact',
  'Enchantment',
  'Planeswalker',
  'Battle',
  'Land',
])

export function createBackupPayload(decks: Deck[], nowIso = new Date().toISOString()): BackupPayload {
  return {
    version: 1,
    exportedAt: nowIso,
    decks: decks.map(sanitizeDeck),
  }
}

export function sanitizeDeck(deck: Deck): Deck {
  const sanitizedCards: DeckCard[] = deck.cards.map((card) => {
    const qty = Math.max(1, Math.floor(Number(card.quantity) || 1))
    const checked = Math.min(qty, Math.max(0, Math.floor(Number(card.checkedCount) || 0)))
    const typeLine = String(card.typeLine || 'Artifact')
    const primaryType: PrimaryType = VALID_PRIMARY_TYPES.has(card.primaryType)
      ? card.primaryType
      : classifyPrimaryType(typeLine)

    const clean: DeckCard = {
      id: String(card.id),
      oracleId: String(card.oracleId),
      scryfallId: String(card.scryfallId),
      name: String(card.name),
      typeLine,
      primaryType,
      isBasicLand:
        typeof card.isBasicLand === 'boolean' ? card.isBasicLand : isBasicLandTypeLine(typeLine),
      quantity: qty,
      checkedCount: checked,
      imageUri: String(card.imageUri || ''),
      setCode: String(card.setCode || ''),
      collectorNumber: String(card.collectorNumber || ''),
    }
    if (card.backImageUri) {
      clean.backImageUri = String(card.backImageUri)
    }
    if (
      typeof card.priceUsd === 'number' &&
      Number.isFinite(card.priceUsd) &&
      card.priceUsd >= 0
    ) {
      clean.priceUsd = Math.round(card.priceUsd * 100) / 100
    }
    return clean
  })

  const sanitized: Deck = {
    id: String(deck.id),
    name: String(deck.name || 'Untitled Deck'),
    status: deck.status === 'inactive' ? 'inactive' : 'active',
    commanderIds: Array.isArray(deck.commanderIds) ? deck.commanderIds.map(String).slice(0, 2) : [],
    cards: sanitizedCards,
    lastStocktakedAt: typeof deck.lastStocktakedAt === 'string' ? deck.lastStocktakedAt : null,
    updatedAt: typeof deck.updatedAt === 'string' ? deck.updatedAt : new Date().toISOString(),
  }

  if (typeof deck.playTonight === 'boolean') {
    sanitized.playTonight = deck.playTonight
  }
  if (typeof deck.sleeveColor === 'string' && deck.sleeveColor.trim()) {
    sanitized.sleeveColor = deck.sleeveColor.trim().slice(0, 64)
  }
  if (typeof deck.listEditedAt === 'string') {
    sanitized.listEditedAt = deck.listEditedAt
  } else if (deck.listEditedAt === null) {
    sanitized.listEditedAt = null
  }
  if (deck.isBinder === true) {
    sanitized.isBinder = true
  }

  return sanitized
}

export function parseBackupJson(rawText: string): Deck[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('File is not valid JSON.')
  }

  let rawDecks: unknown
  if (Array.isArray(parsed)) {
    rawDecks = parsed
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as BackupPayload).decks)) {
    rawDecks = (parsed as BackupPayload).decks
  } else {
    throw new Error('JSON must be an EDHD backup object with a "decks" array.')
  }

  const decks: Deck[] = []
  for (const item of rawDecks as unknown[]) {
    if (!item || typeof item !== 'object') {
      throw new Error('Backup contains an invalid deck entry.')
    }
    const candidate = item as Partial<Deck>
    if (typeof candidate.id !== 'string' || !candidate.id.trim()) {
      throw new Error('Every deck must have a non-empty string "id".')
    }
    if (typeof candidate.name !== 'string' || !candidate.name.trim()) {
      throw new Error(`Deck "${candidate.id}" is missing a valid "name".`)
    }
    if (!Array.isArray(candidate.cards)) {
      throw new Error(`Deck "${candidate.name}" is missing a "cards" array.`)
    }
    for (const c of candidate.cards) {
      if (!c || typeof c !== 'object' || typeof c.name !== 'string' || typeof c.id !== 'string') {
        throw new Error(`Deck "${candidate.name}" contains an invalid card entry.`)
      }
    }
    decks.push(sanitizeDeck(candidate as Deck))
  }

  return decks
}

export function mergeDecks(existing: Deck[], incoming: Deck[]): Deck[] {
  const byId = new Map<string, Deck>()
  for (const deck of existing) {
    byId.set(deck.id, deck)
  }
  for (const deck of incoming) {
    byId.set(deck.id, deck)
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function triggerJsonDownload(decks: Deck[]): void {
  const payload = createBackupPayload(decks)
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const dateStamp = new Date().toISOString().slice(0, 10)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `edhd-backup-${dateStamp}.json`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
