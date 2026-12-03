import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame, sellBuilding } from '../rules'
import type { GameState } from '../state'
import { advanceComputerState } from './driver'
import { chooseDebtLiquidationAction } from './debt-strategy'

const computerDebt = (state: GameState, cash = 0): GameState => ({
  ...state,
  phase: 'debt',
  debt: { debtorId: 0, creditorId: null, amount: 500 },
  players: state.players.map((player) => player.id === 0
    ? { ...player, controller: 'computer' as const, cash }
    : player),
})

describe('computer debt liquidation strategy', () => {
  it('sells buildings before mortgaging any property', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const group = edition.colourGroups.brown
    const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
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

  it('uses the domain rule to sell buildings evenly', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const indexes = edition.colourGroups.brown.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const state = computerDebt({
      ...game,
      owners: Object.fromEntries(indexes.map((index) => [index, 0])),
      buildings: { [indexes[0]]: 2, [indexes[1]]: 1 },
    })
    const invalid = sellBuilding(state, indexes[1])
    expect(invalid).toBe(state)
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

  it('pays immediately once a liquidation step makes the debt affordable', () => {
    const game = createGame(['CPU', 'Human'])
    const edition = getEdition(game.editionId)
    const railroad = edition.spaces.findIndex((entry) => entry.space.type === 'railroad')
    const state = computerDebt({
      ...game,
      owners: { [railroad]: 0 },
    }, 0)
    const mortgageValue = Math.floor(edition.spaces[railroad].space.type === 'railroad'
      ? edition.spaces[railroad].space.price * 0.5
      : 0)
    const debtState = { ...state, debt: { debtorId: 0, creditorId: null, amount: mortgageValue } }
    const mortgaged = advanceComputerState(debtState)
    expect(mortgaged.mortgaged).toContain(railroad)
    expect(mortgaged.debt).toBeNull()
  })

  it('declares bankruptcy only when no legal building sale or mortgage remains', () => {
    const game = createGame(['CPU', 'Human'])
    const state = computerDebt(game, 0)
    const next = advanceComputerState(state)
    expect(next.players.find((player) => player.id === 0)?.bankrupt).toBe(true)
  })
})
