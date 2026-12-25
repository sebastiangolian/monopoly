import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { acceptTrade, createGame, proposeTrade, rejectTrade, validateTrade } from '../rules'
import { getTradeOfferKey, type GameState } from '../state'
import { advanceComputerState } from './driver'
import { createComputerGame } from './simulation'
import { tradeRefusal } from './trade-strategy'
import { MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN, TRADE_REFUSAL_ROUNDS, chooseComputerTradeProposal } from './trade-proposal'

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

function group(name: 'brown' | 'red' | 'yellow'): number[] {
  const edition = getEdition('usa')
  return edition.colourGroups[name].map((id) => edition.spaces.findIndex((entry) => entry.id === id))
}

const brown = () => group('brown')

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

  it('proposes to another computer only what it accepts', () => {
    const state = proposalState()
    const bothComputer = {
      ...state,
      players: state.players.map((player) => ({ ...player, controller: 'computer' as const, difficulty: 'normal' as const })),
    }
    const pending = advanceComputerState(bothComputer, () => 0.5)
    expect(pending.phase).toBe('trade')
    const settled = advanceComputerState(pending, () => 0.5)
    expect(settled.phase).toBe('decision')
    expect(new Set(brown().map((index) => settled.owners[index]))).toEqual(new Set([0]))
  })

  it('makes offers at the end of a turn too, when no space is left to buy', () => {
    const state = { ...proposalState(), phase: 'endTurn' as const }
    expect(chooseComputerTradeProposal(state, 0)).not.toBeNull()
    expect(advanceComputerState(state, () => 0.5).phase).toBe('trade')
  })

  it('swaps streets when both players complete a group', () => {
    const state = proposalState()
    const [red, yellow] = [group('red'), group('yellow')]
    const swap = {
      ...state,
      // Too little money for a cash offer, so only the swap is left.
      players: state.players.map((player) => ({ ...player, cash: 200 })),
      owners: { [red[0]]: 0, [red[1]]: 0, [red[2]]: 1, [yellow[0]]: 1, [yellow[1]]: 1, [yellow[2]]: 0 },
    }
    const proposal = chooseComputerTradeProposal(swap, 0)
    expect(proposal?.offer).toEqual({ cash: 0, properties: [yellow[2]], jailFreeCards: [] })
    expect(proposal?.request).toEqual({ cash: 0, properties: [red[2]], jailFreeCards: [] })
  })

  it('buys no colour in the last round, when only the net worth counts', () => {
    const inRound = (round: number) => chooseComputerTradeProposal({ ...proposalState(), roundLimit: 10, round }, 0)
    expect(inRound(5)).not.toBeNull()
    expect(inRound(10)).toBeNull()
    expect(inRound(8)?.cashOffer ?? 0, 'worth less near the end').toBeLessThan(inRound(5)!.cashOffer)
  })

  it('gives nobody a whole colour on terms it would refuse itself', () => {
    const whole = (owners: GameState['owners'], playerId: number) => Object.values(getEdition('usa').colourGroups)
      .map((ids) => ids.map((id) => getEdition('usa').spaces.findIndex((entry) => entry.id === id)))
      .filter((indexes) => indexes.every((index) => owners[index] === playerId)).length
    for (let seed = 1; seed <= 25; seed++) {
      let state = createComputerGame(['A', 'B', 'C', 'D'], { seed })
      let value = seed
      const random = () => { value = (value * 48271) % 2147483647; return (value % 6000) / 6000 }
      for (let step = 0; step < 3000 && state.phase !== 'gameOver'; step++) {
        const { trade } = state
        const next = advanceComputerState(state, random)
        if (trade) {
          const { proposerId, recipientId, offer, request } = trade
          const owners = { ...state.owners, ...Object.fromEntries(offer.properties.map((index) => [index, recipientId])), ...Object.fromEntries(request.properties.map((index) => [index, proposerId])) }
          const given = whole(owners, recipientId) > whole(state.owners, recipientId) && whole(owners, proposerId) <= whole(state.owners, proposerId)
          if (given) expect(tradeRefusal(state, recipientId, proposerId, request, offer), `seed ${seed}`).toBeNull()
        }
        state = next
      }
    }
  }, 30_000)

  it('leaves the last street alone while it can still be landed on', () => {
    const state = proposalState()
    const owners = { ...state.owners }
    delete owners[brown()[1]]
    expect(chooseComputerTradeProposal({ ...state, owners }, 0)).toBeNull()
  })

  it('asks for refused streets again only some rounds later', () => {
    const state = proposalState()
    const first = chooseComputerTradeProposal(state, 0)!
    const refused = rejectTrade(proposeTrade(state, 0, 1, first.offer, first.request), 1)
    const later = (turns: number): GameState => {
      const last = refused.events![refused.events!.length - 1]
      return {
        ...refused,
        computerTradeTracking: { turnPlayerId: 0, proposalsThisTurn: 0, rejectedOffers: [] },
        events: [...refused.events!, { id: last.id + 1, turn: last.turn + turns, actorId: 0, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' }],
      }
    }
    expect(chooseComputerTradeProposal(later(2), 0)).toBeNull()
    expect(chooseComputerTradeProposal(later(TRADE_REFUSAL_ROUNDS * 2 - 1), 0)).toBeNull()
    expect(chooseComputerTradeProposal(later(TRADE_REFUSAL_ROUNDS * 2), 0)).toEqual(first)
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
  it('uses a tighter cash premium for Hard than Normal bots', () => {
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
    expect(hard!.cashOffer).toBeLessThan(normal!.cashOffer)
  })

  it.each(['easy', 'normal', 'hard'] as const)('%s: does not sell a street back for less than it paid', (difficulty) => {
    const edition = getEdition('usa')
    for (const name of ['pink', 'orange', 'red', 'yellow', 'green'] as const) {
      const [first, second, third] = edition.colourGroups[name].map((id) => edition.spaces.findIndex((entry) => entry.id === id))
      const base = createGame(['Leo', 'Ann', 'Bob'])
      const state: GameState = {
        ...base, phase: 'endTurn', owners: { [first]: 0, [second]: 1, [third]: 2 },
        players: base.players.map((player) => ({ ...player, cash: 3000, ...(player.id === 0 ? { controller: 'computer' as const, difficulty } : {}) })),
      }
      const bought = chooseComputerTradeProposal(state, 0)
      expect(bought, name).not.toBeNull()
      const { recipientId, offer, request } = bought!
      const after = acceptTrade(proposeTrade(state, 0, recipientId, offer, request), recipientId)
      expect(after.owners[request.properties[0]], name).toBe(0)
      expect(tradeRefusal(after, recipientId, 0, offer, request), `${name} for ${offer.cash}`).not.toBeNull()
    }
  })
})
