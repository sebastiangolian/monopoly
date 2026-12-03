import { describe, expect, it } from 'vitest'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { advanceComputerState, getComputerActorId } from './driver'

function auctionState(computerIds: number[] = [0]): GameState {
  const base = createGame(['CPU A', 'CPU B'])
  return {
    ...base,
    phase: 'auction',
    players: base.players.map((player) => ({
      ...player,
      controller: computerIds.includes(player.id) ? 'computer' as const : 'human' as const,
    })),
    auction: {
      propertyIndex: 1,
      participants: base.players.map((player) => ({ playerId: player.id, status: 'active' as const })),
      turnOrder: [0, 1],
      currentBidderId: 0,
      currentBid: 0,
      highestBidderId: null,
    },
  }
}

describe('computer auction driver', () => {
  it('submits one valid bid and advances to the next bidder', () => {
    const state = auctionState()
    const next = advanceComputerState(state)
    expect(next).not.toBe(state)
    expect(next.auction?.currentBid).toBe(20)
    expect(next.auction?.highestBidderId).toBe(0)
    expect(next.auction?.currentBidderId).toBe(1)
  })

  it('allows successive computer bidders to act one at a time', () => {
    const first = advanceComputerState(auctionState([0, 1]))
    expect(first.auction?.currentBid).toBe(20)
    expect(first.auction?.currentBidderId).toBe(1)

    const second = advanceComputerState(first)
    expect(second.auction?.currentBid).toBe(40)
    expect(second.auction?.highestBidderId).toBe(1)
    expect(second.auction?.currentBidderId).toBe(0)
  })

  it('drops out when the next bid exceeds the valuation ceiling', () => {
    const state = auctionState()
    const auction = state.auction
    if (!auction) throw new Error('Expected auction fixture.')
    const next = {
      ...state,
      auction: {
        ...auction,
        currentBid: 1000,
        highestBidderId: 1,
      },
    }
    const result = advanceComputerState(next)
    expect(result.auction).toBeNull()
    expect(result.owners[1]).toBe(1)
  })

  it('does not perform another action after a domain transition', () => {
    const state = auctionState([0, 1])
    const once = advanceComputerState(state)
    expect(once.auction?.currentBid).toBe(20)
    expect(once.auction?.currentBidderId).toBe(1)
    expect(advanceComputerState(once).auction?.currentBid).toBe(40)
  })

  it('does not act for a human bidder in a mixed game', () => {
    const state = auctionState([])
    expect(getComputerActorId(state)).toBe(0)
    expect(advanceComputerState(state)).toBe(state)
  })

  it('leaves a human debtor in control in a mixed game', () => {
    const base = createGame(['Human', 'CPU'])
    const state: GameState = {
      ...base,
      phase: 'debt',
      players: base.players.map((player) => ({
        ...player,
        controller: player.id === 0 ? 'human' as const : 'computer' as const,
      })),
      debt: { debtorId: 0, creditorId: null, amount: 100 },
    }

    expect(getComputerActorId(state)).toBe(0)
    expect(advanceComputerState(state)).toBe(state)
    expect(state.players[0].bankrupt).toBe(false)
    expect(state.debt?.amount).toBe(100)
  })
})
