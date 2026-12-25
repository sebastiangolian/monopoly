import { describe, expect, it } from 'vitest'
import { advanceComputerState } from './ai/driver'
import { bidUpTo, getLoneBidder } from './autoBid'
import { validateGameState } from './persistence'
import { createGame, declareBankruptcy, dropOutOfAuction, mortgageProperty, payDebt, placeAuctionBid, startAuction } from './rules'
import type { GameState } from './state'

/** Ann, a person, stands on this space and has passed; the others are computers. */
function auction(position: number, people = 1, difficulty: 'easy' | 'normal' | 'hard' = 'normal', cash = 1500): GameState {
  const base = createGame(['Ann', 'Bob', 'Cid'])
  return startAuction({
    ...base, phase: 'decision',
    players: base.players.map((player) => player.id === 0 ? { ...player, position, cash } : player.id >= people ? { ...player, controller: 'computer', difficulty } : player),
  })
}
const owned = (game: GameState) => ({ owners: game.owners, cash: game.players.map(({ cash }) => cash), phase: game.phase })

describe('bidding for a person', () => {
  it('ends like the same auction with single taps', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) for (const position of [1, 5, 12, 19, 39]) for (const limit of [15, 60, 100, 233, 1500]) {
      let taps = auction(position, 1, difficulty)
      while (taps.phase === 'auction') {
        const { currentBidderId, currentBid } = taps.auction!
        if (currentBidderId !== 0) taps = advanceComputerState(taps)
        else taps = currentBid < limit ? placeAuctionBid(taps, 0, Math.min(limit, currentBid + 10)) : dropOutOfAuction(taps, 0)
      }
      const start = auction(position, 1, difficulty)
      const asked = bidUpTo(start, 0, limit)
      let done = asked
      if (done.phase === 'auction') {
        // Somebody offers as much or more: the person decides again.
        expect(done.auction).toMatchObject({ currentBidderId: 0 })
        expect(done.auction!.currentBid).toBeGreaterThanOrEqual(limit)
        expect(done.auction!.highestBidderId).not.toBe(0)
        done = dropOutOfAuction(done, 0)
        while (done.phase === 'auction') done = advanceComputerState(done)
      }
      expect(owned(done)).toEqual(owned(taps))
      expect(done.events).toEqual(taps.events)
      expect(validateGameState(asked)).toBe(true)
      expect(1500 - done.players[0].cash).toBeLessThanOrEqual(limit)
    }
  })

  it('is only for the one person among computers, on their turn', () => {
    expect(getLoneBidder(auction(5))).toBe(0)
    expect(getLoneBidder(auction(5, 2))).toBeNull()
    expect(getLoneBidder(createGame(['Ann', 'Bob']))).toBeNull()
    const game = auction(5, 2)
    expect(bidUpTo(game, 0, 500)).toBe(game)
    // Once the other person has left, the game can bid for the one who stays.
    const later = dropOutOfAuction(placeAuctionBid(game, 0, 10), 1)
    expect(getLoneBidder(later)).toBe(0)
    expect(bidUpTo(later, 0, 500)).toBe(later)
    // No bid is higher than what stands already.
    const outbid = bidUpTo(auction(39), 0, 50)
    expect(outbid.phase).toBe('auction')
    expect(bidUpTo(outbid, 0, 50)).toBe(outbid)
  })

  it('stops after one space of a bankrupt player', () => {
    const base = createGame(['Ann', 'Bob', 'Cid', 'Dan'])
    const broke = declareBankruptcy({
      ...base, phase: 'debt', debtResumePhase: 'endTurn', current: 3, owners: { 5: 3, 15: 3 }, debt: { debtorId: 3, creditorId: null, amount: 5000 },
      players: base.players.map((player) => player.id === 0 ? player : { ...player, controller: 'computer', difficulty: 'normal' }),
    })
    let game = broke
    while (game.auction!.currentBidderId !== 0) game = advanceComputerState(game)
    const first = game.auction!.propertyIndex
    const next = bidUpTo(game, 0, 1000)
    expect(next.owners[first]).toBe(0)
    expect(next.phase).toBe('auction')
    expect(next.auction!.propertyIndex).not.toBe(first)
  })

  it('can be saved when the interest for a mortgaged space cannot be paid at once', () => {
    const base = createGame(['Ann', 'Bob', 'Cid'])
    // Cid leaves Boardwalk with a mortgage of $200, and Reading Railroad.
    let game = declareBankruptcy({
      ...base, phase: 'debt', debtResumePhase: 'endTurn', current: 2, owners: { 39: 2, 5: 2, 25: 0 }, mortgaged: [39], debt: { debtorId: 2, creditorId: null, amount: 5000 },
      players: base.players.map((player) => ({ ...player, cash: [155, 150, 0][player.id], ...(player.id && { controller: 'computer' as const, difficulty: 'easy' as const }) })),
    })
    while (game.auction!.currentBidderId !== 0 || game.auction!.propertyIndex !== 39) {
      game = game.auction!.currentBidderId === 0 ? dropOutOfAuction(game, 0) : advanceComputerState(game)
    }
    const won = placeAuctionBid(dropRest(placeAuctionBid(game, 0, 155)), 0, 155)
    expect(won).toMatchObject({ phase: 'debt', debt: { debtorId: 0, creditorId: null, amount: 20 }, owners: { 39: 0 } })
    expect(validateGameState(won)).toBe(true)
    const paid = payDebt(mortgageProperty(won, 25))
    expect(paid.debt).toBeNull()
    expect(validateGameState(paid)).toBe(true)
    expect(paid.phase).toBe(won.bankAuctionQueue!.propertyIndices.length > 0 ? 'auction' : won.bankAuctionQueue!.resumePhase)
  })
})

/** Every computer leaves the auction. */
function dropRest(game: GameState): GameState {
  let state = game
  while (state.phase === 'auction' && state.auction!.currentBidderId !== 0) state = dropOutOfAuction(state, state.auction!.currentBidderId!)
  return state
}
