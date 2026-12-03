import { describe, expect, it } from 'vitest'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { chooseAuctionBid, computerCashReserve } from './auction-strategy'

function auctionState(state: GameState, overrides: Partial<NonNullable<GameState['auction']>> = {}): GameState {
  return {
    ...state,
    phase: 'auction',
    auction: {
      propertyIndex: 1,
      participants: state.players.map((player) => ({ playerId: player.id, status: 'active' as const })),
      turnOrder: state.players.map((player) => player.id),
      currentBidderId: 0,
      currentBid: 0,
      highestBidderId: null,
      ...overrides,
    },
  }
}

function computerGame(): GameState {
  const state = createGame(['CPU', 'Human'])
  return {
    ...state,
    players: state.players.map((player) => player.id === 0
      ? { ...player, controller: 'computer' as const }
      : player),
  }
}

describe('computer auction strategy', () => {
  it('starts with a bounded opening increment and preserves its cash reserve', () => {
    const state = auctionState(computerGame())
    const decision = chooseAuctionBid(state, 0)
    expect(decision.bid).toBe(20)
    expect(decision.reason).toBe('bid')
    expect(decision.maximumBid).toBeLessThanOrEqual(state.players[0].cash - decision.reserve)
    expect(decision.reserve).toBe(computerCashReserve(state))
  })

  it('automatically outbids a human while the next offer remains valuable', () => {
    const state = auctionState(computerGame(), {
      currentBid: 20,
      highestBidderId: 1,
      currentBidderId: 0,
    })
    expect(chooseAuctionBid(state, 0).bid).toBe(40)
  })

  it('outbids a human to complete its own colour group within the valuation ceiling', () => {
    const base = computerGame()
    const state = auctionState({
      ...base,
      owners: { 3: 0 },
    }, {
      currentBid: 40,
      highestBidderId: 1,
      currentBidderId: 0,
    })
    const decision = chooseAuctionBid(state, 0)
    expect(decision.valuationLimit).toBeGreaterThan(41)
    expect(decision.bid).toBe(60)
  })

  it('uses the exact cash remaining after reserve as its bidding ceiling', () => {
    const base = computerGame()
    const state = auctionState({
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 245 } : player),
    }, {
      currentBid: 0,
      highestBidderId: 1,
      currentBidderId: 0,
    })
    const decision = chooseAuctionBid(state, 0)
    expect(decision.reserve).toBe(225)
    expect(decision.maximumBid).toBe(20)
    expect(decision.bid).toBe(20)
  })

  it('drops out when the next offer exceeds strategic value', () => {
    const state = auctionState(computerGame(), {
      currentBid: 1000,
      highestBidderId: 1,
      currentBidderId: 0,
    })
    const decision = chooseAuctionBid(state, 0)
    expect(decision.bid).toBeNull()
    expect(decision.reason).toBe('over-value')
  })

  it('drops out rather than spending the protected reserve', () => {
    const base = computerGame()
    const state = auctionState({
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 40 } : player),
    }, {
      currentBid: 10,
      highestBidderId: 1,
      currentBidderId: 0,
    })
    const decision = chooseAuctionBid(state, 0)
    expect(decision.bid).toBeNull()
    expect(decision.reason).toBe('insufficient-cash')
    expect(decision.maximumBid).toBeLessThan(30)
  })

  it('does not bid when it is not the computer player’s turn', () => {
    const state = auctionState(computerGame(), { currentBidderId: 1 })
    expect(chooseAuctionBid(state, 0).reason).toBe('not-current-bidder')
  })

  it('never bids above its valuation or available cash after reserve', () => {
    const state = auctionState(computerGame(), { currentBid: 5 })
    const decision = chooseAuctionBid(state, 0)
    expect(decision.bid).toBeLessThanOrEqual(decision.valuationLimit)
    expect(decision.bid).toBeLessThanOrEqual(state.players[0].cash - decision.reserve)
  })
})

describe('difficulty-adjusted auction policy', () => {
  it('uses the active seat difficulty for both reserve and valuation', () => {
    const base = computerGame()
    const easy = auctionState({
      ...base,
      players: base.players.map((player) => player.id === 0
        ? { ...player, difficulty: 'easy' as const }
        : player),
    })
    const normal = auctionState(base)
    const hard = auctionState({
      ...base,
      players: base.players.map((player) => player.id === 0
        ? { ...player, difficulty: 'hard' as const }
        : player),
    })
    const easyDecision = chooseAuctionBid(easy, 0)
    const normalDecision = chooseAuctionBid(normal, 0)
    const hardDecision = chooseAuctionBid(hard, 0)
    expect(easyDecision.reserve).toBeGreaterThan(normalDecision.reserve)
    expect(normalDecision.reserve).toBeGreaterThan(hardDecision.reserve)
    expect(easyDecision.valuationLimit).toBeLessThan(normalDecision.valuationLimit)
    expect(normalDecision.valuationLimit).toBeLessThan(hardDecision.valuationLimit)
  })
})
