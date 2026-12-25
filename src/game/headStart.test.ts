import { describe, expect, it } from 'vitest'
import { getEdition } from '../editions'
import { getHeadStart, readHeadStart } from './headStart'
import { validateGameState } from './persistence'
import { createGame } from './rules'

describe('a head start', () => {
  it('gives the chosen players a third more, and the log tells it', () => {
    const game = createGame(['Ann', 'Bob', 'Zoe'], { headStart: [2] })
    expect(game.players.map(({ cash }) => cash)).toEqual([1500, 1500, 2000])
    expect(game.worthHistory).toEqual([[1500, 1500, 2000]])
    expect(game.events?.[0]).toMatchObject({ type: 'gameStarted', headStart: [2] })
    expect(validateGameState(game)).toBe(true)
    expect(validateGameState({ ...game, events: [{ ...game.events![0], headStart: [7] }] } as unknown)).toBe(false)
  })

  it('leaves a game without one as it was', () => {
    expect(createGame(['Ann', 'Bob'], { headStart: [] })).toEqual(createGame(['Ann', 'Bob']))
  })

  it('reads only seats that exist, each once', () => {
    expect(readHeadStart([3, 1, 1, 9, 'x'], 4)).toEqual([1, 3])
    expect(readHeadStart(undefined, 4)).toEqual([])
    for (const id of ['usa', 'europe', 'poland']) expect(getHeadStart(getEdition(id))).toBe(500)
  })
})
