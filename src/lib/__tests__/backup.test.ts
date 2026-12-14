import { describe, expect, it } from 'vitest'
import { createBackupPayload, mergeDecks, parseBackupJson } from '../backup'
import type { Deck } from '../../types/deck'

describe('backup utilities', () => {
  const sampleDeck: Deck = {
    id: 'deck-1',
    name: 'Muldrotha',
    status: 'active',
    commanderIds: ['c1'],
    cards: [
      {
        id: 'c1',
        oracleId: 'o1',
        scryfallId: 's1',
        name: 'Muldrotha, the Gravetide',
        typeLine: 'Legendary Creature — Elemental Avatar',
        primaryType: 'Commander',
        isBasicLand: false,
        quantity: 1,
        checkedCount: 5, // should clamp to quantity (1)
        imageUri: 'https://img.test/muldrotha.jpg',
        setCode: 'dom',
        collectorNumber: '199',
      },
    ],
    lastStocktakedAt: null,
    updatedAt: '2026-12-13T10:00:00Z',
  }

  it('round-trips backup JSON and sanitizes checkedCount bounds', () => {
    const payload = createBackupPayload([sampleDeck])
    const json = JSON.stringify(payload)
    const parsed = parseBackupJson(json)

    expect(parsed).toHaveLength(1)
    expect(parsed[0].name).toBe('Muldrotha')
    expect(parsed[0].cards[0].checkedCount).toBe(1)
    expect('backImageUri' in parsed[0].cards[0]).toBe(false)
  })

  it('rejects malformed JSON and invalid schemas', () => {
    expect(() => parseBackupJson('not json')).toThrow(/not valid JSON/i)
    expect(() => parseBackupJson(JSON.stringify({ foo: 'bar' }))).toThrow(/decks/i)
    expect(() => parseBackupJson(JSON.stringify({ decks: [{ id: '1' }] }))).toThrow(/name/i)
  })

  it('merges decks by ID while preserving untouched existing decks', () => {
    const incoming: Deck = { ...sampleDeck, name: 'Muldrotha v2', updatedAt: '2026-12-14T00:00:00Z' }
    const other: Deck = { ...sampleDeck, id: 'deck-2', name: 'Krenko' }
    const merged = mergeDecks([sampleDeck, other], [incoming])

    expect(merged).toHaveLength(2)
    expect(merged.find((d) => d.id === 'deck-1')?.name).toBe('Muldrotha v2')
    expect(merged.find((d) => d.id === 'deck-2')?.name).toBe('Krenko')
  })
})
