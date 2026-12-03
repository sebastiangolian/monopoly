import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame, dropOutOfAuction, sellBuilding } from '../rules'
import type { GameState } from '../state'
import { advanceComputerState } from './driver'
import { chooseDebtLiquidationAction } from './debt-strategy'

const computerDebt = (state: GameState, amount = 500, cash = 0): GameState => ({
  ...state,
  phase: 'debt',
  debt: { debtorId: 0, creditorId: null, amount },
  players: state.players.map((player) => player.id === 0
    ? { ...player, controller: 'computer' as const, cash }
    : player),
})

describe('computer debt liquidation strategy', () => {
  it('sells buildings before mortgaging any property', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const indexes = edition.colourGroups.brown.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const state = computerDebt({
      ...game,
      owners: Object.fromEntries(indexes.map((index) => [index, 0])),
      buildings: { [indexes[0]]: 2, [indexes[1]]: 1 },
    })
    expect(chooseDebtLiquidationAction(state, 0)).toEqual({ type: 'sellBuilding', propertyIndex: indexes[0] })
    const next = advanceComputerState(state)
    expect(next.buildings[indexes[0]]).toBe(1)
    expect(next.mortgaged).toEqual([])
  })

  it('sells only a legal building level and preserves even development after each step', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const indexes = edition.colourGroups.brown.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const state = computerDebt({
      ...game,
      owners: Object.fromEntries(indexes.map((index) => [index, 0])),
      buildings: { [indexes[0]]: 2, [indexes[1]]: 1 },
    })
    const first = advanceComputerState(state)
    expect(first.buildings).toEqual({ [indexes[0]]: 1, [indexes[1]]: 1 })
    expect(first.mortgaged).toEqual([])
    const second = advanceComputerState(first)
    expect(second.buildings[indexes[0]]).toBeUndefined()
    expect(second.buildings[indexes[1]]).toBe(1)
  })

  it('uses the domain rule to sell buildings evenly', () => {
    const game = createGame(['CPU', 'Human'])
    const indexes = getEdition(game.editionId).colourGroups.brown.map((id) => getEdition(game.editionId).spaces.findIndex((entry) => entry.id === id))
    const state = computerDebt({
      ...game,
      owners: Object.fromEntries(indexes.map((index) => [index, 0])),
      buildings: { [indexes[0]]: 2, [indexes[1]]: 1 },
    })
    expect(sellBuilding(state, indexes[1])).toBe(state)
  })

  it('mortgages the least strategic asset before a complete colour group', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const brown = edition.colourGroups.brown.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const orange = edition.colourGroups.orange.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const railroad = edition.spaces.findIndex((entry) => entry.space.type === 'railroad')
    const state = computerDebt({
      ...game,
      owners: Object.fromEntries([...brown, ...orange, railroad].map((index) => [index, 0])),
    })
    expect(chooseDebtLiquidationAction(state, 0)).toEqual({ type: 'mortgageProperty', propertyIndex: railroad })
    const next = advanceComputerState(state)
    expect(next.mortgaged).toEqual([railroad])
    expect(brown.every((index) => !next.mortgaged.includes(index))).toBe(true)
    expect(orange.every((index) => !next.mortgaged.includes(index))).toBe(true)
  })

  it('retries payment immediately after a sale makes the debt affordable', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const indexes = edition.colourGroups.brown.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const base = computerDebt({
      ...game,
      owners: Object.fromEntries(indexes.map((index) => [index, 0])),
      buildings: { [indexes[0]]: 1 },
    }, 1, 0)
    const proceeds = sellBuilding(base, indexes[0]).players[0].cash
    const state = { ...base, debt: { debtorId: 0, creditorId: null, amount: proceeds } }
    const result = advanceComputerState(state)
    expect(result.debt).toBeNull()
    expect(result.players[0].cash).toBe(0)
    expect(result.buildings[indexes[0]]).toBeUndefined()
  })

  it('mortgages an available asset and pays rather than declaring avoidable bankruptcy', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const railroad = edition.spaces.findIndex((entry) => entry.space.type === 'railroad')
    const mortgageValue = edition.spaces[railroad].space.type === 'railroad'
      ? edition.spaces[railroad].space.price / 2
      : 0
    const state = computerDebt({
      ...game,
      owners: { [railroad]: 0 },
    }, mortgageValue, 0)
    const result = advanceComputerState(state)
    expect(result.debt).toBeNull()
    expect(result.players[0].bankrupt).toBe(false)
    expect(result.mortgaged).toContain(railroad)
  })

  it('processes the next queued obligation after settling the current one', () => {
    const game = createGame(['CPU', 'Human'])
    const state: GameState = {
      ...computerDebt(game, 20, 20),
      pendingPayments: [{ debtorId: 0, creditorId: null, amount: 30 }],
    }
    const result = advanceComputerState(state)
    expect(result.phase).toBe('debt')
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: 30 })
    expect(result.pendingPayments).toEqual([])
    expect(result.players[0].bankrupt).toBe(false)
  })

  it('liquidates again for a queued obligation before declaring bankruptcy', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const railroads = edition.spaces
      .map((entry, index) => entry.space.type === 'railroad' ? index : -1)
      .filter((index) => index >= 0)
    const state: GameState = {
      ...computerDebt({
        ...game,
        owners: { [railroads[0]]: 0, [railroads[1]]: 0 },
      }, 20, 20),
      pendingPayments: [{ debtorId: 0, creditorId: null, amount: 150 }],
    }
    const first = advanceComputerState(state)
    expect(first.debt?.amount).toBe(150)
    const second = advanceComputerState(first)
    expect(second.debt?.amount).toBe(150)
    expect(second.players[0].cash).toBe(100)
    const third = advanceComputerState(second)
    expect(third.debt).toBeNull()
    expect(third.players[0].bankrupt).toBe(false)
    expect(third.mortgaged).toContain(railroads[0])
    expect(third.mortgaged).toContain(railroads[1])
  })

  it('resolves mortgage-transfer interest from a bank auction before starting the next bank auction', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const baltic = edition.spaces.findIndex((entry) => entry.space.name === 'Baltic Avenue')
    const nextProperty = edition.spaces.findIndex((entry) => entry.space.name === 'Mediterranean Avenue')
    const railroad = edition.spaces.findIndex((entry) => entry.space.type === 'railroad')
    const state: GameState = {
      ...game,
      phase: 'auction',
      players: game.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const, cash: 51 }
        : player),
      auction: {
        propertyIndex: baltic,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 1,
        currentBid: 50,
        highestBidderId: 0,
      },
      bankAuctionQueue: { propertyIndices: [nextProperty], resumePhase: 'roll' },
      mortgaged: [baltic],
      owners: { [railroad]: 0 },
    }
    const interestDebt = dropOutOfAuction(state, 1)
    expect(interestDebt.debt?.debtorId).toBe(0)
    expect(interestDebt.debt?.amount).toBe(2)
    const resolved = advanceComputerState(interestDebt)
    expect(resolved.debt).toBeNull()
    expect(resolved.phase).toBe('auction')
    expect(resolved.auction?.propertyIndex).toBe(nextProperty)
    expect(resolved.players[0].bankrupt).toBe(false)
  })

  it('declares bankruptcy only when no legal building sale or mortgage remains', () => {
    const game = createGame(['CPU', 'Human'])
    const next = advanceComputerState(computerDebt(game))
    expect(next.players.find((player) => player.id === 0)?.bankrupt).toBe(true)
  })
})

describe('difficulty-specific debt liquidation', () => {
  it('protects developed colour groups at Hard but sells buildings first at Easy', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const brown = edition.colourGroups.brown.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const railroad = edition.spaces.findIndex((entry) => entry.space.type === 'railroad')
    const makeState = (difficulty: 'easy' | 'normal' | 'hard'): GameState => computerDebt({
      ...game,
      owners: Object.fromEntries([...brown, railroad].map((index) => [index, 0])),
      buildings: { [brown[0]]: 1 },
      players: game.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const, difficulty, cash: 0 }
        : player),
    })
    expect(chooseDebtLiquidationAction(makeState('easy'), 0)).toEqual({
      type: 'sellBuilding', propertyIndex: brown[0],
    })
    expect(chooseDebtLiquidationAction(makeState('normal'), 0)).toEqual({
      type: 'sellBuilding', propertyIndex: brown[0],
    })
    expect(chooseDebtLiquidationAction(makeState('hard'), 0)).toEqual({
      type: 'mortgageProperty', propertyIndex: railroad,
    })
  })
})
