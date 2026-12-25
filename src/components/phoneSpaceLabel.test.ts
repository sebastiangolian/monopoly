import { describe, expect, it } from 'vitest'
import { getEdition } from '../editions'
import { getNarrowSpaceName, getPhoneSpaceLabel } from './phoneSpaceLabel'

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
    expect(getPhoneSpaceLabel('Hamburg').width).toBeGreaterThan(getPhoneSpaceLabel('Virginia').width * 1.1)
  })

  it.each(['usa', 'europe', 'poland'] as const)('has no word on the %s board that would force tiny letters', (edition) => {
    for (const { space } of getEdition(edition).spaces) {
      expect(getPhoneSpaceLabel(space.name).width, space.name).toBeLessThanOrEqual(space.type === 'property' ? 5 : 6.4)
    }
  })

  it('keeps the whole name for a list and measures its longest part', () => {
    const pennsylvania = getNarrowSpaceName('Pennsylvania Avenue')
    expect(pennsylvania.text).toBe('Pennsyl\u00advania Avenue')
    expect(pennsylvania.width).toBeGreaterThan(getNarrowSpaceName('Short Line').width)
  })
})
