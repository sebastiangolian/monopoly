import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { calculateCashReserve, getCashReserve, getInvestmentCashReserve } from './cash-reserve'

function dangerousRentState(): GameState {
  const state = createGame(['CPU', 'Human'])
  const edition = getEdition(state.editionId)
  const target = edition.spaces.findIndex(({ space }) =>
    space.type === 'property' && space.name === 'Boardwalk',
  )
  if (target < 0) throw new Error('Expected the edition to contain Boardwalk.')
  return {
    ...state,
    owners: { [target]: 1 },
    buildings: { [target]: 4 },
    players: state.players.map((player) => player.id === 0
      ? { ...player, position: (target - 7 + edition.spaces.length) % edition.spaces.length }
      : player),
  }
}

describe('dynamic computer cash reserve', () => {
  it('keeps at least the legacy starting-cash reserve in an ordinary early game', () => {
    const state = createGame(['CPU', 'Human', 'Third'])
    const reserve = calculateCashReserve(state, 0)
    expect(reserve.base).toBe(525)
    expect(reserve.rentRisk).toBe(0)
    expect(reserve.repairRisk).toBe(0)
    expect(reserve.obligations).toBe(0)
    expect(reserve.total).toBe(525)
    expect(getCashReserve(state, 0)).toBe(reserve.total)
  })

  it('increases the reserve for a dangerous developed opponent property reachable by dice', () => {
    const state = dangerousRentState()
    const reserve = calculateCashReserve(state, 0)
    expect(reserve.rentRisk).toBeGreaterThan(0)
    expect(reserve.total).toBeGreaterThan(reserve.base)
  })

  it('does not count the computer player own properties as rent exposure', () => {
    const state = dangerousRentState()
    const target = Number(Object.keys(state.owners)[0])
    const ownProperty = {
      ...state,
      owners: { [target]: 0 },
    }
    const reserve = calculateCashReserve(ownProperty, 0)
    expect(reserve.rentRisk).toBe(0)
    expect(reserve.ownedProperties).toBe(1)
  })

  it('reserves cash for the largest repair-card charge on owned buildings', () => {
    const state = dangerousRentState()
    const target = Number(Object.keys(state.owners)[0])
    const developed: GameState = {
      ...state,
      owners: { [target]: 0 },
      buildings: { [target]: 4 },
    }
    const reserve = calculateCashReserve(developed, 0)
    expect(reserve.repairRisk).toBeGreaterThan(0)
    expect(reserve.total).toBeGreaterThan(reserve.base + reserve.rentRisk)
    expect(getInvestmentCashReserve(developed, 0)).toBeGreaterThan(getCashReserve(developed, 0))
  })

  it('adds current and queued obligations owed by the computer player', () => {
    const state = createGame(['CPU', 'Human'])
    const indebted: GameState = {
      ...state,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 40 },
      pendingPayments: [
        { debtorId: 0, creditorId: null, amount: 25 },
        { debtorId: 1, creditorId: null, amount: 90 },
        { debtorId: 0, creditorId: 1, amount: 15 },
      ],
    }
    const reserve = calculateCashReserve(indebted, 0)
    expect(reserve.obligations).toBe(80)
    expect(reserve.total).toBe(reserve.base + reserve.rentRisk + reserve.repairRisk + 80)
  })

  it('raises the base buffer in a late game with two active players', () => {
    const state = createGame(['CPU', 'Human', 'Third'])
    const lateGame: GameState = {
      ...state,
      players: state.players.map((player) => player.id === 2
        ? { ...player, bankrupt: true }
        : player),
    }
    expect(calculateCashReserve(lateGame, 0).base).toBe(656)
  })

  it('returns an empty reserve for a missing or bankrupt player', () => {
    const state = createGame(['CPU', 'Human'])
    expect(calculateCashReserve(state, 99)).toEqual({
      base: 0,
      rentRisk: 0,
      repairRisk: 0,
      obligations: 0,
      total: 0,
      ownedProperties: 0,
    })
  })

  it('is deterministic for an identical game snapshot', () => {
    const state = dangerousRentState()
    expect(calculateCashReserve(state, 0)).toEqual(calculateCashReserve(state, 0))
  })
})

describe('difficulty-adjusted cash reserves', () => {
  it('uses the active computer seat difficulty without changing another seat', () => {
    const base = createGame(['Easy CPU', 'Hard CPU', 'Human'])
    const state: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const, difficulty: 'easy' as const }
        : player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty: 'hard' as const }
          : player),
    }
    expect(calculateCashReserve(state, 0).base).toBe(788)
    expect(calculateCashReserve(state, 1).base).toBe(341)
    expect(calculateCashReserve(state, 2).base).toBe(525)
  })
})
