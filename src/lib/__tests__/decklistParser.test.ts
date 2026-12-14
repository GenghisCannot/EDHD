import { describe, expect, it } from 'vitest'
import { parseDecklist } from '../decklistParser'

describe('parseDecklist', () => {
  it('parses Moxfield, Archidekt, and MTGO formats with commander sections and sets', () => {
    const input = `
// Commander
1 Atraxa, Praetors' Voice (2XM) 190 *F*

// Deck
1 Sol Ring (CMM) 410
1x Rhystic Study [WOT] 25
1 Bala Ged Recovery // Bala Ged Sanctuary (ZNR) 180
12 Island
2 Island

// Sideboard
1 Mana Crypt
`
    const parsed = parseDecklist(input)
    expect(parsed).toHaveLength(5)

    expect(parsed[0]).toMatchObject({
      quantity: 1,
      name: "Atraxa, Praetors' Voice",
      setCode: '2xm',
      collectorNumber: '190',
      isCommander: true,
    })

    expect(parsed[1]).toMatchObject({
      quantity: 1,
      name: 'Sol Ring',
      setCode: 'cmm',
      collectorNumber: '410',
      isCommander: false,
    })

    expect(parsed[2]).toMatchObject({
      quantity: 1,
      name: 'Rhystic Study',
      setCode: 'wot',
      collectorNumber: '25',
    })

    expect(parsed[3]).toMatchObject({
      quantity: 1,
      name: 'Bala Ged Recovery // Bala Ged Sanctuary',
      setCode: 'znr',
      collectorNumber: '180',
    })

    // Duplicate basic land lines merge quantities
    expect(parsed[4]).toMatchObject({
      quantity: 14,
      name: 'Island',
    })
  })

  it('recognizes inline commander markers like #Commander and *CMDR*', () => {
    const parsed = parseDecklist(`
1 Tymna the Weaver #Commander
1 Thrasios, Triton Hero *CMDR*
1 Sol Ring
`)
    expect(parsed[0].isCommander).toBe(true)
    expect(parsed[1].isCommander).toBe(true)
    expect(parsed[2].isCommander).toBe(false)
  })
})
