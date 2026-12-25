import { describe, expect, it } from 'vitest'
import { keepForLater, MAX_OTHER_GAMES, OTHER_GAMES_STORAGE_KEY, readOtherGames, removeCopiesOf, removeOtherGame } from './other-games'
import { buy, createGame, endTurn, rollAndMove } from './rules'
import type { GameState } from './state'

function memory(full = false) {
  const values = new Map<string, string>()
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { if (full) throw new Error('full'); values.set(key, value) } }
}
const game = (first: string, seed = 1) => createGame([first, 'Bob'], { seed })
const names = (storage: ReturnType<typeof memory>) => readOtherGames(storage).map(({ game: other }) => other.players[0].name)

describe('unfinished games', () => {
  it('come back as they were left, the last one first', () => {
    const storage = memory()
    const played = buy(rollAndMove(game('Ann'), [1, 2]))
    expect(keepForLater(played, { now: 100, storage })).toBe('kept')
    expect(keepForLater(game('Cid', 2), { now: 100, storage })).toBe('kept')
    expect(names(storage)).toEqual(['Cid', 'Ann'])
    const [second, first] = readOtherGames(storage)
    expect(first.game).toMatchObject({ owners: played.owners, players: played.players, events: played.events })
    expect(second.id).toBeGreaterThan(first.id)
  })

  it('keep one entry of every game, the latest', () => {
    const storage = memory()
    const start = game('Ann')
    const later = endTurn(buy(rollAndMove(start, [1, 2])))
    keepForLater(start, { now: 1, storage })
    keepForLater(later, { now: 2, storage })
    keepForLater(later, { now: 3, storage })
    expect(readOtherGames(storage)).toHaveLength(1)
    expect(readOtherGames(storage)[0].game.owners).toEqual({ 3: 0 })
    removeCopiesOf(endTurn(buy(rollAndMove(later, [1, 4]))), storage)
    expect(readOtherGames(storage)).toEqual([])
  })

  const fill = () => {
    const storage = memory()
    for (let index = 0; index < MAX_OTHER_GAMES; index++) keepForLater(game(`P${index}`, index + 1), { now: index, storage })
    return storage
  }

  it('do not lose the oldest without a word when there are too many', () => {
    const storage = fill()
    const before = storage.getItem(OTHER_GAMES_STORAGE_KEY)
    expect(keepForLater(game('New', 9), { now: 9, storage })).toBe('too-many')
    expect(storage.getItem(OTHER_GAMES_STORAGE_KEY)).toBe(before)
    expect(keepForLater(game('New', 9), { now: 9, storage, dropOldest: true })).toBe('kept')
    expect(names(storage)).toEqual(['New', 'P4', 'P3', 'P2', 'P1'])
    removeOtherGame(readOtherGames(storage)[0].id, storage)
    expect(names(storage)).toEqual(['P4', 'P3', 'P2', 'P1'])
  })

  it('swap places when all the places are taken', () => {
    const storage = fill()
    const instead = readOtherGames(storage)[1].game
    expect(keepForLater(game('New', 9), { now: 9, storage, instead })).toBe('kept')
    // The one about to be played stays until it is saved as the current game.
    expect(names(storage)).toEqual(['New', 'P4', 'P3', 'P2', 'P1', 'P0'])
    removeCopiesOf(instead, storage)
    expect(names(storage)).toEqual(['New', 'P4', 'P2', 'P1', 'P0'])
  })

  it('never drop an entry that this version cannot read, which takes no place either', () => {
    const storage = fill()
    const entries = JSON.parse(storage.getItem(OTHER_GAMES_STORAGE_KEY)!)
    entries[4].save.version = 99
    storage.setItem(OTHER_GAMES_STORAGE_KEY, JSON.stringify(entries))
    expect(keepForLater(game('New', 9), { now: 9, storage })).toBe('kept')
    expect(keepForLater(game('Next', 10), { now: 10, storage, dropOldest: true })).toBe('kept')
    expect(names(storage)).toEqual(['Next', 'New', 'P4', 'P3', 'P2'])
    expect(JSON.parse(storage.getItem(OTHER_GAMES_STORAGE_KEY)!).at(-1)).toEqual(entries[4])
  })

  it('do not include a finished game, and tell when there is no room', () => {
    const storage = memory()
    expect(keepForLater({ ...game('Ann'), phase: 'gameOver', winnerId: 0 } as GameState, { now: 1, storage })).toBe('kept')
    expect(storage.values.size).toBe(0)
    expect(keepForLater(game('Ann'), { now: 1, storage: memory(true) })).toBe('no-room')
  })

  it('survive an entry that this version cannot read', () => {
    const storage = memory()
    keepForLater(game('Ann'), { now: 1, storage })
    const [entry] = JSON.parse(storage.getItem(OTHER_GAMES_STORAGE_KEY)!)
    storage.setItem(OTHER_GAMES_STORAGE_KEY, JSON.stringify([{ ...entry, id: 7, save: { ...entry.save, version: 99 } }, null, 5, { id: 'x' }, entry]))
    expect(names(storage)).toEqual(['Ann'])
    keepForLater(game('Cid', 2), { now: 9, storage })
    expect(JSON.parse(storage.getItem(OTHER_GAMES_STORAGE_KEY)!).map(({ id }: { id: number }) => id)).toEqual([9, 7, 1])
    storage.setItem(OTHER_GAMES_STORAGE_KEY, 'not json')
    expect(readOtherGames(storage)).toEqual([])
    expect(keepForLater(game('Ann'), { now: 1, storage })).toBe('kept')
  })
})
