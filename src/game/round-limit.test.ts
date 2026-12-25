import { describe, expect, it } from 'vitest'
import { createComputerGame, simulateComputerGame } from './ai/simulation'
import { validateGameState } from './persistence'
import { calculateFinalStandings, createGame, declareBankruptcy, dropOutOfAuction, endTurn, rollForStart } from './rules'
import type { GameState } from './state'

/** End the active player's turn without playing it out. */
const finishTurn = (state: GameState) => endTurn({ ...state, phase: 'endTurn' })
const withCash = (state: GameState, cash: readonly number[]): GameState => ({
  ...state,
  players: state.players.map((player, index) => ({ ...player, cash: cash[index] })),
})

describe('rounds', () => {
  it('advances when the turn passes back to the first remaining player', () => {
    const start = createGame(['Ann', 'Bob', 'Cara'])
    const rounds = [start.round]
    let state = start
    for (let turn = 0; turn < 6; turn++) {
      state = finishTurn(state)
      rounds.push(state.round)
    }
    expect(rounds).toEqual([1, 1, 1, 2, 2, 2, 3])
  })

  it('still advances after the first player went bankrupt', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state: GameState = {
      ...base,
      current: 2,
      players: base.players.map((player) => player.id === 0 ? { ...player, bankrupt: true, cash: 0 } : player),
    }
    const next = finishTurn(state)
    expect([next.current, next.round]).toEqual([1, 2])
  })

  it('counts a save made before rounds existed from the first round', () => {
    const { round: _round, roundLimit: _limit, ...older } = createGame(['Ann', 'Bob'])
    expect(validateGameState(older)).toBe(true)
    expect(finishTurn(finishTurn(older as GameState)).round).toBe(2)
  })
})

describe('the player who starts', () => {
  const dice = (...values: number[]) => () => values.shift()!

  it('is the one with the highest roll', () => {
    expect(rollForStart(3, dice(1, 2, 6, 5, 3, 3))).toEqual({ seat: 1, total: 11 })
  })

  it('is settled by another roll of those who tie', () => {
    expect(rollForStart(3, dice(5, 5, 1, 1, 6, 4, 2, 2, 3, 4))).toEqual({ seat: 2, total: 7 })
  })

  it('gives every seat the same chance', () => {
    const wins = [0, 0, 0, 0]
    let seed = 1
    const die = () => { seed = (seed * 48271) % 2147483647; return 1 + seed % 6 }
    for (let game = 0; game < 4000; game++) wins[rollForStart(4, die).seat]++
    for (const count of wins) expect(count / 1000).toBeCloseTo(1, 0)
  })

  it('begins every round, also after going bankrupt', () => {
    let game = createGame(['A', 'B', 'C'], { opening: { seat: 1, total: 9 } })
    expect(game.current).toBe(1)
    expect(validateGameState(game)).toBe(true)
    const next = () => { game = endTurn({ ...game, phase: 'endTurn' }); return [game.current, game.round] }
    expect([next(), next(), next()]).toEqual([[2, 1], [0, 1], [1, 2]])
    game = { ...game, current: 2, players: game.players.map((player) => player.id === 1 ? { ...player, bankrupt: true, position: -1, cash: 0 } : player) }
    expect([next(), next()]).toEqual([[0, 2], [2, 3]])
  })

  it('lets everyone finish the last round', () => {
    let game: GameState = { ...createGame(['A', 'B'], { opening: { seat: 1, total: 9 }, roundLimit: 1 }), phase: 'endTurn' }
    game = endTurn(game)
    expect(game.phase).toBe('roll')
    expect(endTurn({ ...game, phase: 'endTurn' }).phase).toBe('gameOver')
  })
})

describe('round limit', () => {
  const lastTurn = (cash: readonly number[], patch: Partial<GameState> = {}) => {
    const base = createGame(['Ann', 'Bob', 'Cara'], { roundLimit: 10 })
    return withCash({ ...base, round: 10, current: 2, ...patch }, cash)
  }

  it('never ends a game without a limit', () => {
    const state = { ...createGame(['Ann', 'Bob']), round: 500, current: 1 }
    expect(finishTurn(state)).toMatchObject({ phase: 'roll', round: 501, winnerId: null })
  })

  it('lets every player finish the last round', () => {
    expect(finishTurn(lastTurn([900, 800, 700], { current: 1 })).phase).toBe('roll')
  })

  it('awards the highest net worth, not the most cash, and saves the finished game', () => {
    const finished = finishTurn(lastTurn([900, 700, 800], { owners: { 39: 1 } }))
    expect(finished).toMatchObject({ phase: 'gameOver', winnerId: 1, current: 1, round: 10 })
    expect(finished.events?.[finished.events.length - 1]).toMatchObject({ type: 'gameWon', winnerId: 1 })
    expect(calculateFinalStandings(finished).map(({ playerId, netWorth }) => [playerId, netWorth])).toEqual([[1, 1100], [0, 900], [2, 800]])
    expect(validateGameState(finished)).toBe(true)
  })

  it('breaks a tie by cash, then by seat', () => {
    expect(finishTurn(lastTurn([600, 1000, 1000], { owners: { 39: 0 } })).winnerId).toBe(1)
  })

  it('lists bankrupt players after everyone still in the game', () => {
    const base = lastTurn([0, 100, 200])
    const finished = finishTurn({
      ...base,
      bankruptcyOrder: [0],
      players: base.players.map((player) => player.id === 0 ? { ...player, bankrupt: true } : player),
    })
    expect(calculateFinalStandings(finished).map(({ playerId }) => playerId)).toEqual([2, 1, 0])
  })

  it('rejects a finished game with several players when the limit was not reached', () => {
    const finished = finishTurn(lastTurn([900, 700, 800]))
    expect(validateGameState({ ...finished, round: 9 })).toBe(false)
    expect(validateGameState({ ...finished, roundLimit: null })).toBe(false)
  })

  describe('when the last player of the round goes bankrupt', () => {
    const bankruptCara = (owners: GameState['owners'], round = 10) => {
      const base = lastTurn([500, 900, 0], { owners, round })
      return declareBankruptcy({ ...base, phase: 'debt', debt: { debtorId: 2, creditorId: null, amount: 10 }, debtResumePhase: 'endTurn' })
    }

    it('completes the round', () => {
      expect(bankruptCara({}, 4)).toMatchObject({ current: 0, round: 5, phase: 'roll' })
    })

    it('ends the game after the last round', () => {
      const finished = bankruptCara({})
      expect(finished).toMatchObject({ phase: 'gameOver', winnerId: 1, round: 10 })
      expect(validateGameState(finished)).toBe(true)
    })

    it('auctions the returned properties before the game ends', () => {
      let state = bankruptCara({ 1: 2 })
      expect(state.phase).toBe('auction')
      expect(validateGameState(state)).toBe(true)
      while (state.phase === 'auction') state = dropOutOfAuction(state, state.auction!.currentBidderId!)
      expect(state).toMatchObject({ phase: 'gameOver', winnerId: 1, round: 10 })
      expect(validateGameState(state)).toBe(true)
    })
  })

  it('ends every computer game by the limit, in a state that can be saved', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const initialState = { ...createComputerGame(['A', 'B', 'C', 'D'], { seed }), roundLimit: 20 }
      const { status, reason, turns, state } = simulateComputerGame(['A', 'B', 'C', 'D'], { seed, initialState })
      expect(status, `seed ${seed}: ${reason}`).toBe('completed')
      expect(turns, `seed ${seed}: turns`).toBeLessThanOrEqual(80)
      expect(validateGameState(state), `seed ${seed}: finished game can be saved`).toBe(true)
    }
  })
})
