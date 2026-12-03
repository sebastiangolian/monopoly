import { describe, expect, it } from 'vitest'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { valueProperty } from './property-valuation'

const indexes: Record<string, number> = {
  'Mediterranean Avenue': 1,
  'Baltic Avenue': 3,
  'Reading Railroad': 5,
  'Pennsylvania Railroad': 15,
  'Electric Company': 12,
  'Water Works': 28,
}

const withOwners = (state: GameState, owners: Record<number, number>): GameState => ({
  ...state,
  owners,
})

describe('computer property valuation', () => {
  it('is deterministic for an identical game snapshot', () => {
    const state = createGame(['CPU', 'Human'])
    expect(valueProperty(state, 0, indexes['Mediterranean Avenue']))
      .toEqual(valueProperty(state, 0, indexes['Mediterranean Avenue']))
  })

  it('values completing a colour group above an isolated property', () => {
    const state = createGame(['CPU', 'Human'])
    const mediterranean = indexes['Mediterranean Avenue']
    const baltic = indexes['Baltic Avenue']
    const partial = withOwners(state, { [baltic]: 0 })
    expect(valueProperty(partial, 0, mediterranean).groupCompletionBonus).toBeGreaterThan(0)
    expect(valueProperty(partial, 0, mediterranean).total)
      .toBeGreaterThan(valueProperty(state, 0, mediterranean).total)
  })

  it('adds a denial premium when an opponent is close to completing the group', () => {
    const state = createGame(['CPU', 'Human'])
    const mediterranean = indexes['Mediterranean Avenue']
    const partial = withOwners(state, { [indexes['Baltic Avenue']]: 1 })
    expect(valueProperty(partial, 0, mediterranean).opponentDenialBonus).toBeGreaterThan(0)
    expect(valueProperty(partial, 0, mediterranean).total)
      .toBeGreaterThan(valueProperty(state, 0, mediterranean).total)
  })

  it('increases railroad and utility value with existing holdings', () => {
    const state = createGame(['CPU', 'Human'])
    const railroad = indexes['Reading Railroad']
    const utility = indexes['Electric Company']
    expect(valueProperty(withOwners(state, { [indexes['Pennsylvania Railroad']]: 0 }), 0, railroad).total)
      .toBeGreaterThan(valueProperty(state, 0, railroad).total)
    expect(valueProperty(withOwners(state, { [indexes['Water Works']]: 0 }), 0, utility).total)
      .toBeGreaterThan(valueProperty(state, 0, utility).total)
  })

  it('returns a zero valuation for owned or non-purchasable spaces', () => {
    const state = createGame(['CPU', 'Human'])
    expect(valueProperty(withOwners(state, { 1: 0 }), 0, 1).total).toBe(0)
    expect(valueProperty(state, 0, 0).total).toBe(0)
  })
})
