import { describe, expect, it } from 'vitest'
import { isEarlierMoment, readGameSave, saveGame } from './persistence'
import { buildHouse, buildOnGroup, buy, createGame, endTurn, mortgageProperty, pass, rollAndMove } from './rules'
import type { GameState } from './state'
import { isReversible, takeBack } from './undo'

const start = createGame(['Ann', 'Bob'])
const own: GameState = { ...start, owners: { 6: 0, 8: 0, 9: 0 } }
const without = ({ events: _events, ...game }: GameState) => game

describe('taking a move back', () => {
  it.each([
    ['a purchase', rollAndMove(start, [1, 2]), buy],
    ['a house', own, (game: GameState) => buildHouse(game, 9)],
    ['a house on every street of a colour', own, (game: GameState) => buildOnGroup(game, 6)],
    ['a mortgage', own, (game: GameState) => mortgageProperty(game, 6)],
  ] as const)('gives everything back after %s', (_, before, move) => {
    const after = move(before)
    expect(after).not.toBe(before)
    expect(isReversible({ before, after })).toBe(true)
    const undone = takeBack({ before, after })
    expect(without(undone)).toEqual(without(before))
    expect(undone.events).toEqual([...before.events!, expect.objectContaining({ type: 'undone', actorId: 0, id: before.events!.length + 1 })])
    // Neither moment is an old copy of the other: another window takes over the later one.
    expect(isEarlierMoment(undone, after)).toBe(false)
    expect(isEarlierMoment(after, undone)).toBe(false)
    expect(isEarlierMoment(before, undone)).toBe(true)
    const storage = { value: null as string | null, getItem() { return this.value }, setItem(_key: string, value: string) { this.value = value }, removeItem() { this.value = null } }
    expect(saveGame(undone, storage)).toBe(true)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { events: undone.events } })
  })

  it('is not possible for dice, an auction or the end of a turn', () => {
    const rolled = rollAndMove(start, [1, 2])
    expect(isReversible({ before: start, after: rolled })).toBe(false)
    expect(isReversible({ before: rolled, after: pass(rolled) })).toBe(false)
    const bought = buy(rolled)
    expect(isReversible({ before: bought, after: endTurn(bought) })).toBe(false)
    expect(isReversible({ before: start, after: start })).toBe(false)
    expect(isReversible({ before: start, after: bought })).toBe(false)
  })
})
