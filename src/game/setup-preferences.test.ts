import { describe, expect, it, vi } from 'vitest'
import { defaultSetup, LAST_SETUP_STORAGE_KEY, persistLastSetup, readLastSetup, type GameSetup } from './setup-preferences'

function storageWith(value: string | null) {
  return { getItem: vi.fn(() => value), setItem: vi.fn() }
}

const setup: GameSetup = {
  names: ['Ann', 'Computer 2', 'Bob'],
  controllers: ['human', 'computer', 'human'],
  difficulties: [null, 'hard', null],
  pieces: [5, 1, 0, 3, 4, 2],
  count: 3,
  editionId: 'poland',
  roundLimit: 20, timeLimit: null,
  houseRules: ['parkingPot', 'noAuctions'],
  headStart: [1],
}

describe('last game setup', () => {
  it('restores the setup that was stored', () => {
    const storage = storageWith(null)
    persistLastSetup(setup, storage)
    expect(storage.setItem).toHaveBeenCalledWith(LAST_SETUP_STORAGE_KEY, JSON.stringify(setup))
    expect(readLastSetup(storageWith(JSON.stringify(setup)))).toEqual(setup)
  })

  it.each([
    ['nothing stored', null],
    ['broken JSON', '{'],
    ['a value of another type', '3'],
    ['too few players', JSON.stringify({ ...setup, names: ['Ann'], controllers: ['human'], difficulties: [null] })],
    ['lists of different lengths', JSON.stringify({ ...setup, controllers: ['human', 'human'] })],
    ['a name that is too long', JSON.stringify({ ...setup, names: ['A'.repeat(21), 'B', 'C'] })],
    ['an unknown controller', JSON.stringify({ ...setup, controllers: ['human', 'robot', 'human'] })],
    ['an unknown difficulty', JSON.stringify({ ...setup, difficulties: [null, 'extreme', null] })],
    ['an unknown game length', JSON.stringify({ ...setup, roundLimit: 7 })],
    ['an unknown edition', JSON.stringify({ ...setup, editionId: 'mars' })],
  ])('falls back to the defaults for %s', (_, raw) => {
    expect(readLastSetup(storageWith(raw))).toEqual(defaultSetup())
  })

  it('reads a setup stored before game length existed as having no limit', () => {
    const { roundLimit: _, ...older } = setup
    expect(readLastSetup(storageWith(JSON.stringify(older)))).toEqual({ ...setup, roundLimit: null })
  })

  it('gives every seat its own piece when the setup has none or repeats one', () => {
    const { pieces: _, ...older } = setup
    expect(readLastSetup(storageWith(JSON.stringify(older))).pieces).toEqual([0, 1, 2, 3, 4, 5])
    expect(readLastSetup(storageWith(JSON.stringify({ ...setup, pieces: [6, 6, 99] }))).pieces).toEqual([6, 1, 2, 3, 4, 5])
  })

  it('stays usable when storage throws', () => {
    const blocked = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    }
    expect(readLastSetup(blocked)).toEqual(defaultSetup())
    expect(() => persistLastSetup(setup, blocked)).not.toThrow()
  })

  it('reads a setup stored before house rules, or with unknown ones', () => {
    const { houseRules: _, ...older } = setup
    expect(readLastSetup(storageWith(JSON.stringify(older))).houseRules).toEqual([])
    expect(readLastSetup(storageWith(JSON.stringify({ ...setup, houseRules: ['fastDie', 'doubleSalary'] }))).houseRules).toEqual(['doubleSalary'])
  })
})
