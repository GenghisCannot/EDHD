import type { Deck, DeckCard } from '../types/deck'

function formatLine(card: DeckCard): string {
  const setPart = card.setCode ? ` (${card.setCode.toUpperCase()})` : ''
  const numPart = card.setCode && card.collectorNumber ? ` ${card.collectorNumber}` : ''
  return `${card.quantity} ${card.name}${setPart}${numPart}`
}

/**
 * Formats a Deck into standard Moxfield / Archidekt text format so a physically
 * verified list can be pasted straight back online.
 */
export function formatDecklistForExport(deck: Deck): string {
  const commanders = deck.cards
    .filter((c) => deck.commanderIds.includes(c.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  const mainDeck = deck.cards
    .filter((c) => !deck.commanderIds.includes(c.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  const sections: string[] = []

  if (commanders.length > 0) {
    sections.push(['// Commander', ...commanders.map(formatLine)].join('\n'))
  }

  if (mainDeck.length > 0) {
    sections.push(['// Deck', ...mainDeck.map(formatLine)].join('\n'))
  }

  return sections.join('\n\n')
}
