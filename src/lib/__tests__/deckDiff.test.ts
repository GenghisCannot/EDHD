import { describe, expect, it } from 'vitest'
import { computeDeckDiff } from '../deckDiff'
import { formatDecklistForExport } from '../decklistExporter'
import type { Deck, NormalizedScryfallCard } from '../../types/deck'

function makeNormalized(overrides: Partial<NormalizedScryfallCard>): NormalizedScryfallCard {
  return {
    oracleId: overrides.oracleId ?? 'o-1',
    scryfallId: overrides.scryfallId ?? 's-1',
    name: overrides.name ?? 'Sol Ring',
    typeLine: overrides.typeLine ?? 'Artifact',
    primaryType: overrides.primaryType ?? 'Artifact',
    isBasicLand: overrides.isBasicLand ?? false,
    imageUri: overrides.imageUri ?? 'https://img.test/card.jpg',
    setCode: overrides.setCode ?? 'cmm',
    collectorNumber: overrides.collectorNumber ?? '410',
    ...overrides,
  }
}

describe('computeDeckDiff & formatDecklistForExport', () => {
  const existingDeck: Deck = {
    id: 'deck-1',
    name: 'Atraxa',
    status: 'active',
    commanderIds: ['c-cmdr'],
    lastStocktakedAt: '2026-12-10T00:00:00Z',
    updatedAt: '2026-12-10T00:00:00Z',
    cards: [
      {
        id: 'c-cmdr',
        oracleId: 'o-atraxa',
        scryfallId: 's-atraxa',
        name: "Atraxa, Praetors' Voice",
        typeLine: 'Legendary Creature — Phyrexian Angel Horror',
        primaryType: 'Commander',
        isBasicLand: false,
        quantity: 1,
        checkedCount: 1,
        imageUri: 'https://img.test/atraxa.jpg',
        setCode: '2xm',
        collectorNumber: '190',
      },
      {
        id: 'c-sol',
        oracleId: 'o-sol',
        scryfallId: 's-sol',
        name: 'Sol Ring',
        typeLine: 'Artifact',
        primaryType: 'Artifact',
        isBasicLand: false,
        quantity: 1,
        checkedCount: 1,
        imageUri: 'https://img.test/sol.jpg',
        setCode: 'cmm',
        collectorNumber: '410',
      },
      {
        id: 'c-cut',
        oracleId: 'o-cut',
        scryfallId: 's-cut',
        name: 'Cultivate',
        typeLine: 'Sorcery',
        primaryType: 'Sorcery',
        isBasicLand: false,
        quantity: 1,
        checkedCount: 1,
        imageUri: 'https://img.test/cultivate.jpg',
        setCode: 'cmm',
        collectorNumber: '280',
      },
      {
        id: 'c-isl',
        oracleId: 'o-isl',
        scryfallId: 's-isl',
        name: 'Island',
        typeLine: 'Basic Land — Island',
        primaryType: 'Land',
        isBasicLand: true,
        quantity: 10,
        checkedCount: 9,
        imageUri: 'https://img.test/island.jpg',
        setCode: 'dmu',
        collectorNumber: '278',
      },
    ],
  }

  it('preserves checkedCount on unchanged cards, flags added/cut, and clamps quantity changes', () => {
    const diff = computeDeckDiff(existingDeck, [
      {
        line: { quantity: 1, name: "Atraxa, Praetors' Voice", isCommander: true, rawLine: '' },
        card: makeNormalized({ oracleId: 'o-atraxa', name: "Atraxa, Praetors' Voice", primaryType: 'Creature' }),
      },
      {
        line: { quantity: 1, name: 'Sol Ring', isCommander: false, rawLine: '' },
        card: makeNormalized({ oracleId: 'o-sol', name: 'Sol Ring', priceUsd: 2.5 }),
      },
      {
        line: { quantity: 1, name: 'Rhystic Study', isCommander: false, rawLine: '' },
        card: makeNormalized({
          oracleId: 'o-rhystic',
          name: 'Rhystic Study',
          primaryType: 'Enchantment',
          priceUsd: 42.0,
        }),
      },
      {
        line: { quantity: 8, name: 'Island', isCommander: false, rawLine: '' },
        card: makeNormalized({
          oracleId: 'o-isl',
          name: 'Island',
          primaryType: 'Land',
          isBasicLand: true,
        }),
      },
    ])

    expect(diff.unchangedCount).toBe(2) // Atraxa + Sol Ring
    expect(diff.added.map((c) => c.name)).toEqual(['Rhystic Study'])
    expect(diff.added[0].checkedCount).toBe(0)
    expect(diff.added[0].priceUsd).toBe(42.0)

    expect(diff.cut.map((c) => c.name)).toEqual(['Cultivate'])
    expect(diff.quantityChanged).toHaveLength(1)
    expect(diff.quantityChanged[0].previousQuantity).toBe(10)
    expect(diff.quantityChanged[0].nextQuantity).toBe(8)
    // Island checkedCount 9 clamped to new quantity 8
    expect(diff.quantityChanged[0].card.checkedCount).toBe(8)

    // Sol Ring kept its checkedCount = 1 and refreshed priceUsd = 2.5
    const nextSol = diff.nextCards.find((c) => c.oracleId === 'o-sol')!
    expect(nextSol.checkedCount).toBe(1)
    expect(nextSol.priceUsd).toBe(2.5)
  })

  it('formats a deck back into standard Moxfield text with Commander and Deck sections', () => {
    const exported = formatDecklistForExport(existingDeck)
    expect(exported).toContain('// Commander\n1 Atraxa, Praetors\' Voice (2XM) 190')
    expect(exported).toContain('// Deck\n')
    expect(exported).toContain('10 Island (DMU) 278')
    expect(exported).toContain('1 Sol Ring (CMM) 410')
  })
})
