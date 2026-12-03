import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { advanceComputerState } from './driver'

function investmentState(development = 0, cash = 1500): GameState {
  const state = createGame(['CPU', 'Human'])
  const edition = getEdition(state.editionId)
  const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
  const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
  const opponentPosition = (indexes[0] - 7 + edition.spaces.length) % edition.spaces.length
  return {
    ...state,
    owners: Object.fromEntries(indexes.map((index) => [index, 0])),
    buildings: Object.fromEntries(indexes.map((index) => [index, development])) as GameState['buildings'],
    players: state.players.map((player) => player.id === 0
      ? { ...player, controller: 'computer' as const, cash }
      : { ...player, position: opponentPosition }),
  }
}

describe('computer investment driver', () => {
  it('performs only one successful investment per invocation and can continue next step', () => {
    let state = investmentState()
    const first = advanceComputerState(state, () => 0)
    expect(first).not.toBe(state)
    expect(Object.values(first.buildings).reduce((sum, level) => sum + (typeof level === 'number' ? level : 5), 0)).toBe(1)

    const second = advanceComputerState(first, () => 0)
    expect(second).not.toBe(first)
    expect(Object.values(second.buildings).reduce((sum, level) => sum + (typeof level === 'number' ? level : 5), 0)).toBe(2)
  })

  it('develops a newly completed group over several automated decisions', () => {
    let state = investmentState()
    const edition = getEdition(state.editionId)
    const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
    const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))

    for (let step = 0; step < 6; step += 1) {
      const next = advanceComputerState(state, () => 0)
      if (next === state) break
      state = next
    }

    const levels = indexes.map((index) => state.buildings[index] ?? 0)
    expect(levels.every((level) => typeof level === 'number' && level >= 1)).toBe(true)
    expect(Math.max(...levels as number[]) - Math.min(...levels as number[])).toBeLessThanOrEqual(1)
  })

  it('restores a mortgage before spending money on building', () => {
    const state = investmentState()
    const edition = getEdition(state.editionId)
    const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
    const mortgageIndex = edition.spaces.findIndex((entry) => entry.id === group[0])
    const mortgaged: GameState = { ...state, mortgaged: [mortgageIndex] }
    const next = advanceComputerState(mortgaged, () => 0)
    expect(next.mortgaged).not.toContain(mortgageIndex)
    expect(next.buildings).toEqual(mortgaged.buildings)
  })

  it('upgrades a hotel before attempting another house investment', () => {
    const state = investmentState(4)
    const next = advanceComputerState(state, () => 0)
    expect(Object.values(next.buildings)).toContain('hotel')
    expect(Object.values(next.buildings).filter((level) => level === 4).length)
      .toBeLessThan(Object.values(state.buildings).filter((level) => level === 4).length)
  })

  it('does not act for a human, inactive player, or completed game', () => {
    const state = investmentState()
    const humanState: GameState = {
      ...state,
      players: state.players.map((player) => ({ ...player, controller: 'human' as const })),
    }
    expect(advanceComputerState(humanState)).toBe(humanState)
    const gameOver: GameState = { ...state, phase: 'gameOver' }
    expect(advanceComputerState(gameOver)).toBe(gameOver)
  })

  it('does not mutate the supplied state when an investment is not affordable', () => {
    const state = investmentState(0, 100)
    const next = advanceComputerState(state, () => 0)
    expect(next).not.toBe(state)
    expect(next.players[0].cash).toBe(state.players[0].cash)
    expect(next.buildings).toEqual(state.buildings)
  })
})
