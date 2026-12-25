import { describe, expect, it } from 'vitest'
import { timeToEarn } from './ai/trade-strategy'
import { validateGameState } from './persistence'
import { addPlayedTime, expectedLastRound, LONGEST_TURN_MS, minutesLeft } from './playTime'
import { createGame, endTurn } from './rules'
import type { GameState } from './state'

const MINUTE = 60_000
const timed = (changes: Partial<GameState> = {}): GameState => ({ ...createGame(['Ann', 'Bob', 'Cara'], { seed: 1, timeLimit: 30 }), ...changes })

describe('a game with a time limit', () => {
  it('counts the time and says how much is left', () => {
    const game = addPlayedTime(timed(), 90_000.4)
    expect(game.playedMs).toBe(90_000)
    expect(minutesLeft(game)).toBe(29)
    expect(minutesLeft(timed())).toBe(30)
    expect(minutesLeft(timed({ playedMs: 30 * MINUTE - 1 }))).toBe(1)
    expect(validateGameState(game)).toBe(true)
  })

  it('makes the round in which the time runs out the last one, and tells it once', () => {
    let game = addPlayedTime(timed({ round: 7, playedMs: 30 * MINUTE - 5 }), 5)
    expect(game).toMatchObject({ roundLimit: 7, phase: 'roll' })
    expect(game.events?.at(-1)).toMatchObject({ type: 'lastRound', reason: 'time', actorId: null })
    expect(minutesLeft(game)).toBeNull()
    expect(validateGameState(game)).toBe(true)
    expect(addPlayedTime(game, MINUTE)).toBe(game)
    // Everybody else has their turn in this round.
    for (const seat of [1, 2]) {
      game = endTurn({ ...game, phase: 'endTurn' })
      expect(game).toMatchObject({ current: seat, phase: 'roll' })
    }
    game = endTurn({ ...game, phase: 'endTurn' })
    expect(game.phase).toBe('gameOver')
    expect(validateGameState(game)).toBe(true)
  })

  it('counts a game left lying open as one long turn at most', () => {
    expect(addPlayedTime(timed(), 60 * MINUTE).playedMs).toBe(LONGEST_TURN_MS)
  })

  it('leaves other games alone', () => {
    const game = createGame(['Ann', 'Bob'], { seed: 1 })
    expect(addPlayedTime(game, MINUTE)).toBe(game)
    expect(minutesLeft(game)).toBeNull()
    expect('timeLimit' in game).toBe(false)
    const over = timed({ phase: 'gameOver', winnerId: 0 })
    expect(addPlayedTime(over, MINUTE)).toBe(over)
  })

  it('expects the last round at the pace so far, so that computers do not buy what cannot earn any more', () => {
    expect(expectedLastRound(timed())).toBeNull()
    expect(expectedLastRound(timed({ round: 11, playedMs: 20 * MINUTE }))).toBe(15)
    expect(expectedLastRound(timed({ round: 11, playedMs: 20 * MINUTE, roundLimit: 11 }))).toBe(11)
    expect(timeToEarn(timed({ round: 2, playedMs: MINUTE }))).toBe(1)
    expect(timeToEarn(timed({ round: 30, playedMs: 29.5 * MINUTE }))).toBeLessThan(0.5)
  })

  it('refuses a save with a broken clock', () => {
    expect(validateGameState(timed({ playedMs: -1 }))).toBe(false)
    expect(validateGameState(timed({ timeLimit: 0 }))).toBe(false)
  })
})
