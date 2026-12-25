import { describe, expect, it } from 'vitest'
import { simulateComputerGame } from './ai/simulation'
import type { GameEvent, GameEventPayload } from './events'
import { createGame, payDebt } from './rules'
import { calculateGameStatistics, getRentEarned } from './statistics'
import type { GameState } from './state'

const withEvents = (events: (GameEventPayload & { actorId?: number })[]): GameState => ({
  ...createGame(['Ann', 'Bob']),
  events: events.map((event, index) => ({ id: index + 1, turn: 1, actorId: 0, ...event }) as GameEvent),
})
const rent = (propertyIndex: number, paid: number, unpaid = 0) =>
  ({ type: 'rentPaid', propertyIndex, debtorId: 0, creditorId: 1, amount: paid + unpaid, paid, unpaid }) as const

describe('game statistics', () => {
  it('is empty for a new game and for a save without history', () => {
    const empty = { rentCollected: 0, rentPaid: 0, propertiesBought: 0, buildingsBuilt: 0, jailVisits: 0 }
    const expected = { players: [{ playerId: 0, ...empty }, { playerId: 1, ...empty }], bestSpace: null, highestRent: null }
    expect(calculateGameStatistics(createGame(['Ann', 'Bob']))).toEqual(expected)
    expect(calculateGameStatistics({ ...createGame(['Ann', 'Bob']), events: undefined })).toEqual(expected)
  })

  it('counts rent, purchases, auction wins, buildings and Jail for the right player', () => {
    const { players } = calculateGameStatistics(withEvents([
      { type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      { type: 'auction', action: 'won', propertyIndex: 3, bidderId: 1, amount: 20 },
      { type: 'auction', action: 'bid', propertyIndex: 3, bidderId: 1, amount: 20 },
      { type: 'buildingChanged', action: 'builtHouse', propertyIndex: 1, previousLevel: null, nextLevel: 1, amount: 50 },
      { type: 'buildingChanged', action: 'builtHotel', propertyIndex: 1, previousLevel: 4, nextLevel: 'hotel', amount: 50 },
      { type: 'buildingChanged', action: 'soldBuilding', propertyIndex: 1, previousLevel: 1, nextLevel: null, amount: 25 },
      { type: 'jail', action: 'sent', reason: 'goToJail' },
      { type: 'jail', action: 'attemptFailed', reason: 'doubles', attempt: 1 },
      rent(3, 40),
    ]))
    expect(players).toEqual([
      { playerId: 0, rentCollected: 0, rentPaid: 40, propertiesBought: 1, buildingsBuilt: 2, jailVisits: 1 },
      { playerId: 1, rentCollected: 40, rentPaid: 0, propertiesBought: 1, buildingsBuilt: 0, jailVisits: 0 },
    ])
  })

  it('adds the rest of a rent that was settled as a debt, but not other debts', () => {
    const settled = { type: 'debt', action: 'settled', debtorId: 0, creditorId: 1, amount: 70, paid: 70 } as const
    expect(calculateGameStatistics(withEvents([rent(3, 30, 70), settled])).players[1].rentCollected).toBe(100)
    expect(calculateGameStatistics(withEvents([rent(3, 30), settled])).players[1].rentCollected).toBe(30)
  })

  it('matches the events that the rules record for a settled rent debt', () => {
    const base = withEvents([rent(3, 30, 70)])
    const state = payDebt({ ...base, phase: 'debt', debt: { debtorId: 0, creditorId: 1, amount: 70 }, debtResumePhase: 'endTurn' })
    expect(calculateGameStatistics(state).players[0].rentPaid).toBe(100)
  })

  it('finds the space that earned the most rent in total', () => {
    expect(calculateGameStatistics(withEvents([rent(39, 50), rent(3, 40), rent(3, 40)])).bestSpace).toEqual({ index: 3, rent: 80 })
    expect(calculateGameStatistics(withEvents([rent(39, 50), rent(3, 50)])).bestSpace).toEqual({ index: 3, rent: 50 })
    expect(calculateGameStatistics(withEvents([rent(39, 0, 50)])).bestSpace).toBeNull()
  })

  it('balances rent collected and paid over complete computer games', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { state } = simulateComputerGame(['A', 'B', 'C'], { seed, maxTurns: 150 })
      const { players, bestSpace } = calculateGameStatistics(state)
      const collected = players.reduce((total, player) => total + player.rentCollected, 0)
      expect(collected, `seed ${seed}`).toBeGreaterThan(0)
      expect(players.reduce((total, player) => total + player.rentPaid, 0), `seed ${seed}`).toBe(collected)
      expect(bestSpace!.rent, `seed ${seed}`).toBeLessThanOrEqual(collected)
    }
  })
})

describe('the rent a space has earned', () => {
  const start = { type: 'gameStarted', playerIds: [0, 1] } as const

  it('is what its present owner got for it, raised money included', () => {
    const settled = { type: 'debt', action: 'settled', debtorId: 0, creditorId: 1, amount: 70, paid: 70 } as const
    const earlier = { type: 'rentPaid', propertyIndex: 3, debtorId: 1, creditorId: 0, amount: 8, paid: 8, unpaid: 0 } as const
    const game = { ...withEvents([start, earlier, rent(3, 30, 70), settled, rent(5, 25), rent(3, 4)]), owners: { 3: 1, 6: 1 } }
    expect(getRentEarned(game, 3)).toBe(104)
    expect(getRentEarned(game, 6)).toBe(0)
    expect(getRentEarned(game, 5)).toBeNull()
  })

  it('is not told without the beginning of the log', () => {
    expect(getRentEarned({ ...withEvents([rent(3, 30)]), owners: { 3: 1 } }, 3)).toBeNull()
  })
})
