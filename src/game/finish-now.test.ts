import { describe, expect, it } from 'vitest'
import { advanceComputerState } from './ai/driver'
import { finishAfterRound, finishNow } from './finish-now'
import { summarizeFinishedGame } from './finished-games'
import { validateGameState } from './persistence'
import { calculateFinalStandings, calculateNetWorth, createGame, endTurn, getLeader, proposeTrade, startAuction } from './rules'
import type { GameState } from './state'

const table = (over: Partial<GameState> = {}, cash = [900, 1200, 300]): GameState => {
  const base = createGame(['Ann', 'Bob', 'Cid'])
  return { ...base, phase: 'endTurn', owners: { 39: 0, 5: 2 }, ...over, players: base.players.map((player) => ({ ...player, cash: cash[player.id] })) }
}

describe('a game finished early', () => {
  it('is won by the highest net worth', () => {
    const over = finishNow(table())
    expect(over).toMatchObject({ phase: 'gameOver', winnerId: 0, finishedEarly: true })
    expect(calculateFinalStandings(over).map(({ playerId, netWorth }) => [playerId, netWorth])).toEqual([[0, 1300], [1, 1200], [2, 500]])
    expect(validateGameState(over)).toBe(true)
    expect(finishNow(over)).toBe(over)
    expect(summarizeFinishedGame(over, 1).players.map(({ name }) => name)).toEqual(['Ann', 'Bob', 'Cid'])
    // Without the mark the save would not make sense.
    expect(validateGameState({ ...over, finishedEarly: undefined })).toBe(false)
  })

  it('takes offers and auctions off the table', () => {
    const offer = proposeTrade(table(), 0, 2, { cash: 100, properties: [], jailFreeCards: [] }, { cash: 0, properties: [5], jailFreeCards: [] })
    expect(offer.phase).toBe('trade')
    expect(finishNow(offer)).toMatchObject({ phase: 'gameOver', trade: null, owners: { 5: 2 } })
    const standing = table({ phase: 'decision' })
    const auction = startAuction({ ...standing, players: standing.players.map((player) => player.id === 0 ? { ...player, position: 6 } : player) })
    expect(auction.phase).toBe('auction')
    expect(finishNow(auction)).toMatchObject({ phase: 'gameOver', auction: null })
    expect(validateGameState(finishNow(auction))).toBe(true)
  })

  it('has debts paid first, by mortgages or bankruptcy', () => {
    // Cid owes Bob $350: $300 in cash and a railroad worth $100 as a mortgage.
    const owing = table({ phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 2, creditorId: 1, amount: 350 } })
    const paid = finishNow(owing)
    expect(paid).toMatchObject({ phase: 'gameOver', winnerId: 1, debt: null, mortgaged: [5] })
    expect(paid.players.map(({ cash }) => cash)).toEqual([900, 1550, 50])
    expect(paid.players[2].controller).toBe('human')
    expect(validateGameState(paid)).toBe(true)
    const broke = finishNow({ ...owing, debt: { ...owing.debt!, amount: 3000 } })
    expect(broke.players[2].bankrupt).toBe(true)
    expect(calculateFinalStandings(broke).at(-1)?.playerId).toBe(2)
    expect(validateGameState(broke)).toBe(true)
  })

  it('works at any moment of a game of computers', () => {
    let seed = 7919
    const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647 }
    const base = createGame(['Ann', 'Bob', 'Cid'])
    let game: GameState = { ...base, players: base.players.map((player) => ({ ...player, controller: 'computer', difficulty: 'normal' })) }
    const phases = new Set<string>()
    for (let step = 0; step < 900 && game.phase !== 'gameOver'; step++) {
      game = advanceComputerState(game, random)
      phases.add(game.phase)
      if (game.phase === 'gameOver') break
      const over = finishNow(game)
      expect(validateGameState(over), `${step} ${game.phase}`).toBe(true)
      if (over.finishedEarly) expect(calculateNetWorth(over, over.winnerId!)).toBe(calculateNetWorth(over, getLeader(over).id))
    }
    expect([...phases]).toEqual(expect.arrayContaining(['auction', 'debt', 'trade', 'decision', 'jail']))
  })
})

describe('a game finished after the round', () => {
  it('gives everybody their turn in the round, and is over then', () => {
    let game = finishAfterRound(table({ round: 6, roundLimit: 20 }))
    expect(game).toMatchObject({ phase: 'endTurn', round: 6, roundLimit: 6, finishedEarly: true })
    expect(game.events?.at(-1)).toMatchObject({ type: 'lastRound', reason: 'agreed' })
    expect(validateGameState(game)).toBe(true)
    expect(finishAfterRound(game)).toBe(game)
    for (const seat of [1, 2]) {
      game = { ...endTurn(game), phase: 'endTurn' }
      expect(game.current).toBe(seat)
    }
    game = endTurn(game)
    expect(game).toMatchObject({ phase: 'gameOver', winnerId: 0, finishedEarly: true })
    expect(validateGameState(game)).toBe(true)
  })

  it('is not offered in the last round or after the end', () => {
    const last = table({ round: 20, roundLimit: 20 })
    expect(finishAfterRound(last)).toBe(last)
    const over = finishNow(table())
    expect(finishAfterRound(over)).toBe(over)
  })
})
