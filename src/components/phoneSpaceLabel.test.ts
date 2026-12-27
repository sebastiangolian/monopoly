import { describe, expect, it } from 'vitest'
import { getEdition } from '../editions'
import { getLineWidths, getNarrowSpaceName, getPhoneSpaceLabel, isShortened, widthOf } from './phoneSpaceLabel'

describe('getPhoneSpaceLabel', () => {
  it('keeps the part of the name that identifies the space', () => {
    expect(getPhoneSpaceLabel('Oriental Avenue')).toMatchObject({ text: 'Oriental', lines: 1 })
    expect(getPhoneSpaceLabel('Jail / Just Visiting')).toMatchObject({ text: 'Jail', lines: 1 })
    expect(getPhoneSpaceLabel('Community Chest')).toMatchObject({ text: 'Community Chest', lines: 2 })
  })

  it('lets long words break', () => {
    expect(getPhoneSpaceLabel('Mediterranean Avenue')).toMatchObject({ text: 'Mediter\u00adranean', lines: 2 })
  })

  it('measures wide letters as wider than narrow ones', () => {
    expect(getPhoneSpaceLabel('Hamburg').whole[0]).toBeGreaterThan(getPhoneSpaceLabel('Virginia').whole[0] * 1.1)
  })

  it('measures the longest line for one, two, three and four lines', () => {
    const { whole, broken } = getPhoneSpaceLabel('Pennsylvania Railroad')
    expect(whole[0]).toBeCloseTo(widthOf('Pennsylvania Railroad'), 1)
    expect(whole.slice(1)).toEqual([getLineWidths('Pennsylvania')[0], getLineWidths('Pennsylvania')[0], getLineWidths('Pennsylvania')[0]])
    // A broken word has lines of its own: "Pennsyl-", "vania", "Railroad".
    expect(broken.slice(0, 2)).toEqual(whole.slice(0, 2))
    expect(broken[2]).toBe(getLineWidths('Pennsyl-')[0])
    // Short words share a line.
    expect(getLineWidths('Idź do Więzienia')[1]).toBe(getLineWidths('Więzienia')[0])
  })

  it.each(['usa', 'europe', 'poland', 'spain'] as const)('has no word on the %s board that would force tiny letters', (edition) => {
    for (const { space } of getEdition(edition).spaces) {
      const { broken } = getPhoneSpaceLabel(space.name)
      expect(broken[space.type === 'property' ? 1 : 2], space.name).toBeLessThanOrEqual(space.type === 'property' ? 5 : 6.3)
    }
  })

  it('shortens the few names that never fit beside a tag and houses', () => {
    expect(getPhoneSpaceLabel('St. Charles Place').text).toBe('St. Charles')
    expect(getPhoneSpaceLabel('Gorzów Wielkopolski').text).toBe('Gorzów Wlkp.')
    expect([isShortened('St. Charles Place'), isShortened('Park Place'), isShortened('constructor')]).toEqual([true, false, false])
  })

  it('keeps the whole name for a list and measures its longest part', () => {
    const pennsylvania = getNarrowSpaceName('Pennsylvania Avenue')
    expect(pennsylvania.text).toBe('Pennsyl\u00advania Avenue')
    expect(pennsylvania.width).toBeGreaterThan(getNarrowSpaceName('Short Line').width)
  })
})
