import { describe, expect, it } from 'vitest'
import { EDITIONS } from './index'

describe('edition board labels', () => {
  it.each(Object.entries(EDITIONS))('%s defines complete labels for all 40 board spaces', (_id, edition) => {
    expect(edition.spaces).toHaveLength(40)

    for (const [index, entry] of edition.spaces.entries()) {
      expect(entry.space.name, `${edition.id} space ${index + 1} full name`).toBeTruthy()
      expect(entry.abbreviation, `${edition.id} space ${index + 1} compact label`).toBeTruthy()
      expect(entry.abbreviation!.length, `${edition.id} space ${index + 1} compact label length`).toBeLessThanOrEqual(12)
    }
  })

  it('keeps the full edition name separate from the compact label', () => {
    for (const edition of Object.values(EDITIONS)) {
      for (const [index, entry] of edition.spaces.entries()) {
        expect(entry.space.name, `${edition.id} space ${index + 1}`).not.toBe('')
        expect(entry.abbreviation, `${edition.id} space ${index + 1}`).not.toBe('')
      }
    }
  })
})
