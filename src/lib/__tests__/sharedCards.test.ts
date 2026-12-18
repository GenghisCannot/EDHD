import { describe, expect, it } from 'vitest'
import {
  buildCannibalizePlan,
  buildGameNightPlan,
  buildPrepPullList,
  buildSharedCardGroups,
  computeSharingSavings,
  executeActivationAndCannibalize,
  getDeckReadiness,
  getSleeveMatchStatus,
  stowCardInBinder,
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

  it('ranks overlapping active decks with BEST MATCH and activates/transfers atomically', () => {
    const inactiveTarget: Deck = {
      id: 'deck-target',
      name: 'Muldrotha',
      status: 'inactive',
      commanderIds: [],
      cards: [
        makeCard({ id: 't-sol', oracleId: 'oracle-sol', name: 'Sol Ring', checkedCount: 0 }),
        makeCard({ id: 't-rhys', oracleId: 'oracle-rhys', name: 'Rhystic Study', checkedCount: 0 }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }
    const donorBest: Deck = {
      id: 'donor-best',
      name: 'Atraxa',
      status: 'active',
      commanderIds: [],
      cards: [
        makeCard({ id: 'db-sol', oracleId: 'oracle-sol', name: 'Sol Ring', checkedCount: 1, setCode: 'cmm', collectorNumber: '410' }),
        makeCard({ id: 'db-rhys', oracleId: 'oracle-rhys', name: 'Rhystic Study', checkedCount: 1, setCode: 'wot', collectorNumber: '25' }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }
    const donorSecond: Deck = {
      id: 'donor-second',
      name: 'Yuriko',
      status: 'active',
      commanderIds: [],
      cards: [
        makeCard({ id: 'ds-sol', oracleId: 'oracle-sol', name: 'Sol Ring', checkedCount: 1, setCode: 'ltc', collectorNumber: '284' }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }

    const plan = buildCannibalizePlan([inactiveTarget, donorSecond, donorBest], 'deck-target')
    expect(plan.activeDonors).toHaveLength(2)
    expect(plan.activeDonors[0]).toMatchObject({ deckId: 'donor-best', overlapCount: 2, isBestMatch: true })
    expect(plan.activeDonors[1]).toMatchObject({ deckId: 'donor-second', overlapCount: 1, isBestMatch: false })

    const result = executeActivationAndCannibalize([inactiveTarget, donorSecond, donorBest], {
      targetDeckId: 'deck-target',
      transfers: [
        { fromDeckId: 'donor-second', fromCardId: 'ds-sol', toCardId: 't-sol' },
        { fromDeckId: 'donor-best', fromCardId: 'db-rhys', toCardId: 't-rhys' },
      ],
    })

    expect(result).not.toBeNull()
    expect(result!.transferredCount).toBe(2)
    const activated = result!.decks.find((d) => d.id === 'deck-target')!
    expect(activated.status).toBe('active')
    expect(activated.cards.find((c) => c.id === 't-sol')?.checkedCount).toBe(1)
    expect(activated.cards.find((c) => c.id === 't-sol')?.setCode).toBe('ltc')
    expect(activated.cards.find((c) => c.id === 't-rhys')?.checkedCount).toBe(1)
    expect(result!.decks.find((d) => d.id === 'donor-second')!.cards[0].checkedCount).toBe(0)
    expect(result!.decks.find((d) => d.id === 'donor-best')!.cards[1].checkedCount).toBe(0)
  })

  it('detects Game Night Bag conflicts, prevents double-booking donor copies, and flags sleeve matches', () => {
    const tonightA: Deck = {
      id: 'tonight-a',
      name: 'Atraxa',
      status: 'active',
      playTonight: true,
      sleeveColor: 'Matte Black',
      commanderIds: [],
      cards: [
        makeCard({ id: 'a-rhys', oracleId: 'o-rhys', name: 'Rhystic Study', checkedCount: 1, priceUsd: 45 }),
        makeCard({ id: 'a-dock', oracleId: 'o-dock', name: 'Cyclonic Rift', checkedCount: 0, priceUsd: 35 }),
      ],
      lastStocktakedAt: '2026-12-10T00:00:00Z',
      listEditedAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-13T00:00:00Z',
    }
    const tonightB: Deck = {
      id: 'tonight-b',
      name: 'Yuriko',
      status: 'active',
      playTonight: true,
      sleeveColor: 'Matte Ivory',
      commanderIds: [],
      cards: [
        makeCard({ id: 'b-rhys', oracleId: 'o-rhys', name: 'Rhystic Study', checkedCount: 0, priceUsd: 45 }),
        makeCard({ id: 'b-dock', oracleId: 'o-dock', name: 'Cyclonic Rift', checkedCount: 0, priceUsd: 35 }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }
    const benchedDonor: Deck = {
      id: 'benched',
      name: 'Krenko',
      status: 'inactive',
      playTonight: false,
      sleeveColor: 'Matte Black',
      commanderIds: [],
      cards: [
        makeCard({ id: 'k-dock', oracleId: 'o-dock', name: 'Cyclonic Rift', checkedCount: 1, priceUsd: 35 }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }

    const plan = buildGameNightPlan([tonightA, tonightB, benchedDonor])
    expect(plan.nominatedDecks).toHaveLength(2)
    // Both Rhystic Study (own 1, need 2) and Cyclonic Rift (own 1, need 2) are flagged as conflicts
    expect(plan.conflicts.map((c) => c.cardName)).toEqual(['Rhystic Study', 'Cyclonic Rift'])
    // Only 1 Cyclonic Rift exists in benchedDonor -> must NOT double-book to both tonightA and tonightB
    expect(plan.totalPullCount).toBe(1)
    expect(plan.pullsBySourceBox[0].pulls[0].sleeveMatch.kind).toBe('same')
    expect(plan.pullsBySourceBox[0].pulls[0].sleeveMatch.label).toContain('SAME SLEEVE')

    // Sleeve match mismatch detection
    expect(getSleeveMatchStatus('Matte Black', 'Matte Ivory').label).toBe(
      'RE-SLEEVE (Matte Black → Matte Ivory)',
    )

    // Play-Ready Gate & Stale List detection
    const readinessA = getDeckReadiness(tonightA, [tonightA, tonightB, benchedDonor])
    expect(readinessA.isPlayReady).toBe(false)
    expect(readinessA.isListEditedSinceTally).toBe(true)
    expect(readinessA.reclaimableItems).toHaveLength(1)
    expect(readinessA.reclaimableItems[0].bestSource?.deckName).toBe('Krenko')
  })

  it('stows cards into virtual Staple Binder, prioritizes Binder pulls, and computes USD savings', () => {
    const deckA: Deck = {
      id: 'deck-a',
      name: 'Atraxa',
      status: 'active',
      commanderIds: [],
      cards: [
        makeCard({ id: 'a-rhys', oracleId: 'o-rhys', name: 'Rhystic Study', checkedCount: 1, priceUsd: 45 }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }
    const deckB: Deck = {
      id: 'deck-b',
      name: 'Yuriko',
      status: 'active',
      commanderIds: [],
      cards: [
        makeCard({ id: 'b-rhys', oracleId: 'o-rhys', name: 'Rhystic Study', checkedCount: 0, priceUsd: 45 }),
      ],
      lastStocktakedAt: null,
      updatedAt: '2026-12-13T00:00:00Z',
    }

    const stowed = stowCardInBinder([deckA, deckB], { fromDeckId: 'deck-a', fromCardId: 'a-rhys' })
    expect(stowed).not.toBeNull()
    const binder = stowed!.decks.find((d) => d.isBinder)!
    expect(binder.cards).toHaveLength(1)
    expect(binder.cards[0].checkedCount).toBe(1)
    expect(stowed!.decks.find((d) => d.id === 'deck-a')!.cards[0].checkedCount).toBe(0)

    // Binder is prioritized first in Prep Pull List for deckB
    const prep = buildPrepPullList(stowed!.decks, 'deck-b')
    expect(prep).toHaveLength(1)
    expect(prep[0].sources[0].isBinder).toBe(true)

    // Pulling from Binder removes the depleted entry cleanly
    const pulled = transferPhysicalCopy(stowed!.decks, {
      fromDeckId: binder.id,
      fromCardId: binder.cards[0].id,
      toDeckId: 'deck-b',
      toCardId: 'b-rhys',
    })
    expect(pulled!.decks.find((d) => d.isBinder)!.cards).toHaveLength(0)

    // Sharing savings math
    const groups = buildSharedCardGroups(pulled!.decks)
    const savings = computeSharingSavings(groups)
    expect(savings.savedUsd).toBe(45)
    expect(savings.sharedDuplicateSlots).toBe(1)
  })
})
