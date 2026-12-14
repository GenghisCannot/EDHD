import { describe, expect, it } from 'vitest'
import {
  buildPrepPullList,
  buildSharedCardGroups,
  transferPhysicalCopy,
} from '../sharedCards'
import type { Deck, DeckCard } from '../../types/deck'

function makeCard(overrides: Partial<DeckCard>): DeckCard {
  return {
    id: overrides.id ?? 'c1',
    oracleId: overrides.oracleId ?? 'o1',
    scryfallId: overrides.scryfallId ?? 's1',
    name: overrides.name ?? 'Sol Ring',
    typeLine: overrides.typeLine ?? 'Artifact',
    primaryType: overrides.primaryType ?? 'Artifact',
    isBasicLand: overrides.isBasicLand ?? false,
    quantity: overrides.quantity ?? 1,
    checkedCount: overrides.checkedCount ?? 0,
    imageUri: overrides.imageUri ?? 'https://img.test/sol.jpg',
    setCode: overrides.setCode ?? 'cmm',
    collectorNumber: overrides.collectorNumber ?? '410',
    ...overrides,
  }
}

describe('sharedCards helpers', () => {
  const deckActive: Deck = {
    id: 'deck-a',
    name: 'Atraxa',
    status: 'active',
    commanderIds: [],
    cards: [
      makeCard({ id: 'a-sol', oracleId: 'oracle-sol', name: 'Sol Ring', checkedCount: 0 }),
      makeCard({
        id: 'a-isl',
        oracleId: 'oracle-island',
        name: 'Island',
        typeLine: 'Basic Land — Island',
        primaryType: 'Land',
        isBasicLand: true,
        quantity: 8,
        checkedCount: 8,
      }),
    ],
    lastStocktakedAt: null,
    updatedAt: '2026-12-13T00:00:00Z',
  }

  const deckInactive: Deck = {
    id: 'deck-b',
    name: 'Krenko',
    status: 'inactive',
    commanderIds: [],
    cards: [
      makeCard({
        id: 'b-sol',
        oracleId: 'oracle-sol',
        name: 'Sol Ring',
        scryfallId: 's-krenko-sol',
        setCode: 'ltc',
        collectorNumber: '284',
        checkedCount: 1,
      }),
      makeCard({
        id: 'b-isl',
        oracleId: 'oracle-island',
        name: 'Island',
        typeLine: 'Basic Land — Island',
        primaryType: 'Land',
        isBasicLand: true,
        quantity: 4,
        checkedCount: 4,
      }),
    ],
    lastStocktakedAt: null,
    updatedAt: '2026-12-13T00:00:00Z',
  }

  const deckOtherActive: Deck = {
    id: 'deck-c',
    name: 'Yuriko',
    status: 'active',
    commanderIds: [],
    cards: [
      makeCard({ id: 'c-sol', oracleId: 'oracle-sol', name: 'Sol Ring', checkedCount: 1 }),
    ],
    lastStocktakedAt: null,
    updatedAt: '2026-12-13T00:00:00Z',
  }

  it('groups shared non-basic cards by oracleId and excludes basic lands', () => {
    const groups = buildSharedCardGroups([deckActive, deckInactive])
    expect(groups).toHaveLength(1)
    expect(groups[0].oracleId).toBe('oracle-sol')
    expect(groups[0].totalNeeded).toBe(2)
    expect(groups[0].totalCheckedIn).toBe(1)
  })

  it('builds Prep Deck pull-list prioritizing inactive source decks first', () => {
    const pull = buildPrepPullList([deckActive, deckOtherActive, deckInactive], 'deck-a')
    expect(pull).toHaveLength(1)
    expect(pull[0].cardName).toBe('Sol Ring')
    expect(pull[0].sources[0].deckId).toBe('deck-b') // inactive prioritized before active deck-c
  })

  it('transfers a physical copy between decks and syncs exact printing metadata', () => {
    const res = transferPhysicalCopy([deckActive, deckInactive], {
      fromDeckId: 'deck-b',
      fromCardId: 'b-sol',
      toDeckId: 'deck-a',
      toCardId: 'a-sol',
      syncPrinting: true,
    })

    expect(res).not.toBeNull()
    const nextA = res!.decks.find((d) => d.id === 'deck-a')!
    const nextB = res!.decks.find((d) => d.id === 'deck-b')!

    expect(nextA.cards[0].checkedCount).toBe(1)
    expect(nextA.cards[0].setCode).toBe('ltc')
    expect(nextA.cards[0].collectorNumber).toBe('284')
    expect(nextB.cards[0].checkedCount).toBe(0)
  })
})
