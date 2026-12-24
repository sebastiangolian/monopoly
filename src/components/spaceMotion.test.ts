import { describe, expect, it } from 'vitest'
import { getSpaceChange } from './spaceMotion'

describe('getSpaceChange', () => {
  it('tells a purchase, a new building and nothing worth showing apart', () => {
    expect(getSpaceChange({}, { owner: 0 })).toBe('bought')
    expect(getSpaceChange({ owner: 0 }, { owner: 1 })).toBe('bought')
    expect(getSpaceChange({ owner: 0, development: 4 }, { owner: 0, development: 'hotel' })).toBe('built')
    expect(getSpaceChange({ owner: 0, development: 'hotel' }, { owner: 0, development: 4 })).toBeNull()
    expect(getSpaceChange({ owner: 0 }, {})).toBeNull()
    expect(getSpaceChange({ owner: 0, development: 2 }, { owner: 0, development: 2 })).toBeNull()
  })
})
