import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame, proposeTrade, rejectTrade, validateTrade } from '../rules'
import { getTradeOfferKey, type GameState } from '../state'
import { MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN, chooseComputerTradeProposal } from './trade-proposal'

function proposalState(editionId = 'usa'): GameState {
  const base = createBase(editionId)
  const edition = getEdition(editionId)
  const group = edition.colourGroups.brown
  const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
  const missing = indexes[indexes.length - 1]
  return {
    ...base,
    phase: 'decision',
    players: base.players.map((player) => ({
      ...player,
      controller: player.id === 0 ? 'computer' as const : 'human' as const,
    })),
    owners: Object.fromEntries(indexes.map((index) => [index, index === missing ? 1 : 0])),
  }
}

function createBase(editionId: string): GameState {
  return createGame(['CPU', 'Human'], { editionId })
}

describe('computer trade proposal strategy', () => {
  it.each(['usa', 'europe', 'poland'])('generates only legal, affordable proposals for %s', (editionId) => {
    const state = proposalState(editionId)
    const proposal = chooseComputerTradeProposal(state, 0)
    expect(proposal).not.toBeNull()
    if (!proposal) return
    expect(validateTrade(state, 0, proposal.recipientId, proposal.offer, proposal.request)).toBe(true)
    expect(proposal.recipientId).toBe(1)
    expect(state.players[0].cash - proposal.cashOffer).toBeGreaterThanOrEqual(0)
    expect(proposal.offer.cash).toBe(proposal.cashOffer)
    expect(proposal.request.properties).toEqual([proposal.propertyIndex])
    expect(chooseComputerTradeProposal(state, 0)).toEqual(proposal)
  })

  it('does not propose when the bot is not the active computer player', () => {
    const state = proposalState()
    expect(chooseComputerTradeProposal({ ...state, current: 1 }, 0)).toBeNull()
    expect(chooseComputerTradeProposal({
      ...state,
      players: state.players.map((player) => player.id === 0
        ? { ...player, controller: 'human' as const }
        : player),
    }, 0)).toBeNull()
  })

  it('enforces the per-turn proposal limit', () => {
    const state = proposalState()
    const limited = {
      ...state,
      computerTradeTracking: {
        turnPlayerId: 0,
        proposalsThisTurn: MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN,
        rejectedOffers: [],
      },
    }
    expect(chooseComputerTradeProposal(limited, 0)).toBeNull()
  })

  it('does not repeat an offer already rejected during this turn', () => {
    const state = proposalState()
    const candidate = chooseComputerTradeProposal(state, 0)
    expect(candidate).not.toBeNull()
    if (!candidate) return
    const rejected = {
      ...state,
      computerTradeTracking: {
        turnPlayerId: 0,
        proposalsThisTurn: 1,
        rejectedOffers: [getTradeOfferKey(0, candidate.recipientId, candidate.offer, candidate.request)],
      },
    }
    expect(chooseComputerTradeProposal(rejected, 0)).toBeNull()
  })

  it('counts bot proposals and remembers a rejected offer through the domain flow', () => {
    const state = proposalState()
    const candidate = chooseComputerTradeProposal(state, 0)
    expect(candidate).not.toBeNull()
    if (!candidate) return
    const pending = proposeTrade(state, 0, candidate.recipientId, candidate.offer, candidate.request)
    expect(pending.computerTradeTracking?.proposalsThisTurn).toBe(1)
    const rejected = rejectTrade(pending, candidate.recipientId)
    expect(rejected.phase).toBe('decision')
    expect(rejected.computerTradeTracking?.proposalsThisTurn).toBe(1)
    expect(rejected.computerTradeTracking?.rejectedOffers).toContain(
      getTradeOfferKey(0, candidate.recipientId, candidate.offer, candidate.request),
    )
    expect(chooseComputerTradeProposal(rejected, 0)).toBeNull()
  })

  it('does not propose a trade to another computer player', () => {
    const state = proposalState()
    const bothComputer = {
      ...state,
      players: state.players.map((player) => ({ ...player, controller: 'computer' as const })),
    }
    expect(chooseComputerTradeProposal(bothComputer, 0)).toBeNull()
  })

  it('does not propose a property from a colour group containing buildings', () => {
    const state = proposalState()
    const propertyIndex = getEdition(state.editionId).spaces.findIndex((entry) =>
      entry.id === getEdition(state.editionId).colourGroups.brown[0],
    )
    expect(chooseComputerTradeProposal({
      ...state,
      buildings: { [propertyIndex]: 1 },
    }, 0)).toBeNull()
  })
})

describe('difficulty-adjusted trade proposal fairness', () => {
  it('offers progressively larger premiums for Easy, Normal and Hard bots', () => {
    const proposalFor = (difficulty: 'easy' | 'normal' | 'hard') => {
      const base = proposalState()
      const state = {
        ...base,
        players: base.players.map((player) => player.id === 0
          ? { ...player, difficulty }
          : player),
      }
      return chooseComputerTradeProposal(state, 0)
    }
    const easy = proposalFor('easy')
    const normal = proposalFor('normal')
    const hard = proposalFor('hard')
    expect(easy).not.toBeNull()
    expect(normal).not.toBeNull()
    expect(hard).not.toBeNull()
    expect(easy!.cashOffer).toBeLessThan(normal!.cashOffer)
    expect(normal!.cashOffer).toBeLessThan(hard!.cashOffer)
  })
})
