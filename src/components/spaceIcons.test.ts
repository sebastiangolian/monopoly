import { describe, expect, it } from 'vitest'
import { getEdition } from '../editions'
import { getSpaceArt } from './spaceIcons'

describe('getSpaceArt', () => {
  it.each(['usa', 'europe', 'poland'] as const)('gives every space of the %s board that is not a street its own kind of drawing', (id) => {
    const art = getEdition(id).spaces.map(({ space }, index) => (space.type === 'property' ? undefined : getSpaceArt(space, index)))
    expect([art[0], art[10], art[20], art[30]]).toEqual(['go', 'jail', 'car', 'siren'])
    expect([art[12], art[28]]).toEqual(['bulb', 'tap'])
    expect([art[4], art[38]]).toEqual(['coins', 'gem'])
    expect([art[2], art[7], art[5]]).toEqual(['chest', 'question', 'train'])
    expect(art.filter(Boolean)).toHaveLength(18)
  })
})
