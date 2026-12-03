import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame, unmortgageProperty } from '../rules'
import type { GameState } from '../state'
import { getCashReserve } from './cash-reserve'
import { advanceComputerState } from './driver'
import { choosePropertyToUnmortgage } from './unmortgage-strategy'

function mortgagedGroupState(cash = 1500): GameState {
  const game = createGame(['CPU', 'Human'])
  const edition = getEdition(game.editionId)
  const group = edition.colourGroups.brown
  const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
  const target = indexes[0]
  return {
    ...game,
    owners: Object.fromEntries(indexes.map((index) => [index, 0])),
    mortgaged: [target],
    players: game.players.map((player) => player.id === 0
      ? { ...player, controller: 'computer' as const, cash }
      : { ...player, position: (target - 7 + edition.spaces.length) % edition.spaces.length }),
  }
}

describe('computer mortgage recovery strategy', () => {
  it('selects a mortgage whose release restores rent on a complete colour group', () => {
    const state = mortgagedGroupState()
    const candidate = choosePropertyToUnmortgage(state, 0)
    expect(candidate).not.toBeNull()
    expect(candidate?.expectedRentIncrease).toBeGreaterThan(0)
    expect(candidate?.groupRecoveryBonus).toBeGreaterThan(0)
    expect(candidate?.interest).toBeGreaterThan(0)
  })

  it('accounts for the edition mortgage principal and interest in the investment cost', () => {
    const state = mortgagedGroupState()
    const candidate = choosePropertyToUnmortgage(state, 0)!
    const edition = getEdition(state.editionId)
    const space = edition.spaces[candidate.propertyIndex].space
    if (!('price' in space)) throw new Error('Expected a purchasable space.')
    const principal = Math.round(space.price * edition.mortgage.valueRatio)
    const interest = Math.round(principal * edition.mortgage.interestRate)
    expect(candidate.principal).toBe(principal)
    expect(candidate.interest).toBe(interest)
    expect(candidate.cost).toBe(principal + interest)
  })

  it('keeps the dynamic reserve untouched after releasing a mortgage', () => {
    const state = mortgagedGroupState()
    const candidate = choosePropertyToUnmortgage(state, 0)!
    const next = unmortgageProperty(state, candidate.propertyIndex)
    expect(next).not.toBe(state)
    expect(next.mortgaged).not.toContain(candidate.propertyIndex)
    expect(next.players[0].cash).toBeGreaterThanOrEqual(getCashReserve(next, 0))
  })

  it('does not release a mortgage when the payment would breach the reserve', () => {
    const state = mortgagedGroupState(300)
    expect(choosePropertyToUnmortgage(state, 0)).toBeNull()
  })

  it('does not release another player mortgage or act for a human', () => {
    const state = mortgagedGroupState()
    expect(choosePropertyToUnmortgage({
      ...state,
      owners: { ...state.owners, [state.mortgaged[0]]: 1 },
    }, 0)).toBeNull()
    expect(choosePropertyToUnmortgage({
      ...state,
      players: state.players.map((player) => ({ ...player, controller: 'human' as const })),
    }, 0)).toBeNull()
  })

  it('automatically unmortgages before making further building decisions', () => {
    const state = mortgagedGroupState()
    const candidate = choosePropertyToUnmortgage(state, 0)!
    const next = advanceComputerState(state)
    expect(next.mortgaged).not.toContain(candidate.propertyIndex)
    expect(next.players[0].cash).toBe(state.players[0].cash - candidate.cost)
  })

  it('does not propose mortgages outside an ordinary computer turn', () => {
    const state = mortgagedGroupState()
    expect(choosePropertyToUnmortgage({ ...state, phase: 'debt' }, 0)).toBeNull()
    expect(choosePropertyToUnmortgage({ ...state, current: 1 }, 0)).toBeNull()
  })
})
