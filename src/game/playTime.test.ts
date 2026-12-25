import { describe, expect, it } from 'vitest'
import { timeToEarn } from './ai/trade-strategy'
import { skipComputerActionsUntilHuman } from './ai/skip-to-human'
import { validateGameState } from './persistence'
import { addPlayedTime, expectedLastRound, LONGEST_TURN_MS, minutesLeft } from './playTime'
import { createGame, declareBankruptcy, endTurn, payDebt, rollAndMove } from './rules'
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

  it('ends the game when the time runs out in the last turn of a round', () => {
    const before = timed({ current: 2, round: 7, phase: 'endTurn', playedMs: 30 * MINUTE - 5 })
    const next = endTurn(before)
    expect(next).toMatchObject({ round: 8, current: 0, phase: 'roll' })
    const over = addPlayedTime(next, 5, 7)
    expect(over).toMatchObject({ phase: 'gameOver', round: 7, roundLimit: 7 })
    expect(validateGameState(over)).toBe(true)
    // In the turn before it everybody after that player still has one.
    expect(addPlayedTime(endTurn({ ...before, current: 1 }), 5, 7)).toMatchObject({ phase: 'roll', round: 7, roundLimit: 7 })
  })

  it('plays a round to its end when somebody has already played in it', () => {
    // Bob ended the last turn he saw in round 7; the computers after and before him have played since.
    const start = endTurn(timed({ current: 2, round: 7, phase: 'endTurn', playedMs: 30 * MINUTE - 5 }))
    const played = endTurn({ ...rollAndMove(start, [1, 3]), phase: 'endTurn', debt: null, debtResumePhase: null })
    expect(played).toMatchObject({ round: 8, current: 1, phase: 'roll' })
    expect(addPlayedTime(played, 5, 7)).toMatchObject({ phase: 'roll', round: 8, roundLimit: 8 })
    // Also after an extra roll of the first player.
    expect(addPlayedTime({ ...rollAndMove(start, [2, 2]), phase: 'roll' }, 5, 7)).toMatchObject({ phase: 'roll', roundLimit: 8 })
  })

  it('knows whose bankruptcy ended a round', () => {
    const last = timed({ current: 2, round: 7, phase: 'endTurn', playedMs: 30 * MINUTE - 5 })
    const bankrupt = (state: GameState, debtorId: number) => declareBankruptcy({ ...state, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId, creditorId: null, amount: 9000 } })
    // The last player of the round rolls and is out: nobody has played in the round that follows.
    const rolled = rollAndMove(endTurn({ ...last, current: 1 }), [1, 3])
    const next = bankrupt(rolled, 2)
    expect(next).toMatchObject({ round: 8, current: 0 })
    expect(addPlayedTime(next, 5, 7)).toMatchObject({ phase: 'gameOver', round: 7, roundLimit: 7 })
    // The first player of the new round has rolled, then somebody else is out: this round goes on.
    const begun = rollAndMove(endTurn(last), [1, 3])
    expect(addPlayedTime(bankrupt(begun, 2), 5, 7)).toMatchObject({ round: 8, current: 0, roundLimit: 8 })
    expect(addPlayedTime(bankrupt(begun, 2), 5, 7).phase).not.toBe('gameOver')
    // The first player of the new round has rolled and is out: this round goes on too.
    expect(addPlayedTime(bankrupt(begun, 0), 5, 7)).toMatchObject({ phase: 'roll', round: 8, current: 1, roundLimit: 8 })
  })

  it('waits for a debt that the last turn of the round left', () => {
    const next = endTurn(timed({ current: 2, round: 7, phase: 'endTurn', playedMs: 30 * MINUTE - 5 }))
    const owing = addPlayedTime({ ...next, phase: 'debt', debtResumePhase: 'roll', debt: { debtorId: 1, creditorId: null, amount: 10 } }, 5, 7)
    expect(owing).toMatchObject({ phase: 'debt', roundLimit: 7 })
    expect(payDebt(owing)).toMatchObject({ phase: 'gameOver', round: 7 })
  })

  it('leaves computers alone with the end that the clock would bring', () => {
    const game = timed({ round: 15, playedMs: 28 * MINUTE })
    const computers = { ...game, players: game.players.map((player) => ({ ...player, controller: 'computer' as const, difficulty: 'normal' as const })) }
    expect(skipComputerActionsUntilHuman(computers, () => 0.4)).toMatchObject({ phase: 'gameOver', round: 15, roundLimit: 15 })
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
