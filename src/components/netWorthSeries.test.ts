import { describe, expect, it } from 'vitest'
import { createGame, endTurn } from '../game/rules'
import { readGameSave, GAME_SAVE_VERSION } from '../game/persistence'
import type { GameState } from '../game/state'
import { netWorthSeries, niceMaximum, spread } from './netWorthSeries'

const endBothTurns = (game: GameState) => endTurn({ ...endTurn({ ...game, phase: 'endTurn' }), phase: 'endTurn' })

describe('net worth by round', () => {
  it('adds one point when a round ends, not after every turn', () => {
    const start = createGame(['Ann', 'Bob'])
    expect(start.worthHistory).toEqual([[1500, 1500]])
    expect(endTurn({ ...start, phase: 'endTurn' }).worthHistory).toHaveLength(1)
    const richer = { ...start, players: start.players.map((player) => ({ ...player, cash: player.id === 0 ? 1700 : 1300 })) }
    expect(endBothTurns(richer).worthHistory).toEqual([[1500, 1500], [1700, 1300]])
  })

  it('has the last round once when the limit ends the game', () => {
    const last = { ...createGame(['Ann', 'Bob'], { roundLimit: 10 }), round: 10 }
    const over = endBothTurns(last)
    expect(over.phase).toBe('gameOver')
    expect(netWorthSeries(over)).toEqual([[1500, 1500], [1500, 1500]])
  })

  it('ends with the final amounts when the game stops in the middle of a round', () => {
    const game = createGame(['Ann', 'Bob'])
    const over = { ...game, players: game.players.map((player) => ({ ...player, cash: player.id === 0 ? 3000 : 0, bankrupt: player.id === 1 })) }
    expect(netWorthSeries(over)).toEqual([[1500, 1500], [3000, 0]])
    expect(netWorthSeries({ ...game, worthHistory: undefined })).toBeNull()
  })

  it('drops a damaged history and keeps the game', () => {
    const read = (worthHistory: unknown) => {
      const raw = JSON.stringify({ version: GAME_SAVE_VERSION, game: { ...createGame(['Ann', 'Bob']), worthHistory } })
      const result = readGameSave({ getItem: () => raw, setItem: () => {}, removeItem: () => {} })
      return result.status === 'loaded' ? result.game.worthHistory : result.status
    }
    expect(read([[1500, 1500], [1400, 1600]])).toEqual([[1500, 1500], [1400, 1600]])
    expect(read([[1500], 'x'])).toBeUndefined()
    expect(read(undefined)).toBeUndefined()
    // More rounds than the game has had.
    expect(read([[1500, 1500], [1400, 1600], [1300, 1700]])).toBeUndefined()
  })
})

describe('the scale and the pieces', () => {
  it.each([[1500, 2000], [2000, 2000], [7200, 8000], [9100, 10000], [12000, 20000], [0, 10]])('takes a clean maximum for %d', (highest, maximum) => {
    expect(niceMaximum(highest)).toBe(maximum)
  })

  it('moves pieces apart without leaving the plot or changing their order', () => {
    expect(spread([50, 50, 52], 15, 100)).toEqual([50, 65, 80])
    expect(spread([100, 98, 99], 15, 100)).toEqual([100, 70, 85])
  })
})
