import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame } from '../rules'
import type { GameState, TradeAssets } from '../state'
import { evaluateTradeForRecipient, tradeRefusal, valueTradeProperty } from './trade-strategy'

const empty: TradeAssets = { cash: 0, properties: [], jailFreeCards: [] }

function tradeFixture(): GameState {
  return createGame(['Human', 'Computer'])
}

function propertyIndex(state: GameState, name: string): number {
  const index = getEdition(state.editionId).spaces.findIndex((entry) => entry.space.name === name)
  if (index < 0) throw new Error(`Missing property: ${name}`)
  return index
}

describe('computer trade valuation', () => {
  it('rejects handing an opponent a monopoly for a small cash payment', () => {
    const base = tradeFixture()
    const [first, second] = getEdition(base.editionId).colourGroups.brown.map((id) =>
      getEdition(base.editionId).spaces.findIndex((entry) => entry.id === id),
    )
    const state: GameState = { ...base, owners: { [first]: 1, [second]: 0 } }
    const evaluation = evaluateTradeForRecipient(
      state, 0, 1,
      { ...empty, cash: 20 },
      { ...empty, properties: [first] },
    )

    expect(evaluation.opponentMonopolyGain).toBeGreaterThan(0)
    expect(evaluation.ownMonopolyGain).toBe(0)
    expect(evaluation.score).toBeLessThan(0)
  })

  it('scores a clearly beneficial cash offer positively and deterministically', () => {
    const state = tradeFixture()
    const offer = { ...empty, cash: 500 }
    const first = evaluateTradeForRecipient(state, 0, 1, offer, empty)
    expect(first.score).toBe(500)
    expect(evaluateTradeForRecipient(state, 0, 1, offer, empty)).toEqual(first)
  })

  it('includes mortgage-transfer interest in the value of a received property', () => {
    const state = tradeFixture()
    const target = propertyIndex(state, 'Mediterranean Avenue')
    const clearValue = valueTradeProperty(state, 1, target)
    const mortgaged = { ...state, mortgaged: [target] }
    expect(valueTradeProperty(mortgaged, 1, target)).toBeLessThan(clearValue)
    expect(clearValue - valueTradeProperty(mortgaged, 1, target)).toBeGreaterThan(0)
  })

  it('accounts for cash as an exact one-to-one value', () => {
    const state = tradeFixture()
    const evaluation = evaluateTradeForRecipient(
      state, 0, 1, { ...empty, cash: 125 }, { ...empty, cash: 40 },
    )
    expect(evaluation.receivedValue).toBe(125)
    expect(evaluation.givenValue).toBe(40)
    expect(evaluation.score).toBe(85)
  })

  it('returns an unacceptably low score for missing or identical participants', () => {
    const state = tradeFixture()
    expect(evaluateTradeForRecipient(state, 0, 99, empty, empty).score).toBe(Number.NEGATIVE_INFINITY)
    expect(evaluateTradeForRecipient(state, 0, 0, empty, empty).score).toBe(Number.NEGATIVE_INFINITY)
  })
})

describe('difficulty-adjusted trade valuation', () => {
  it('penalizes granting an opponent a monopoly more strongly at Hard than Easy', () => {
    const base = tradeFixture()
    const [first, second] = getEdition(base.editionId).colourGroups.brown.map((id) =>
      getEdition(base.editionId).spaces.findIndex((entry) => entry.id === id),
    )
    const withDifficulty = (difficulty: 'easy' | 'normal' | 'hard'): GameState => ({
      ...base,
      players: base.players.map((player) => player.id === 1
        ? { ...player, controller: 'computer' as const, difficulty }
        : player),
      owners: { [first]: 1, [second]: 0 },
    })
    const offer = { ...empty, cash: 100 }
    const request = { ...empty, properties: [first] }
    const easy = evaluateTradeForRecipient(withDifficulty('easy'), 0, 1, offer, request)
    const normal = evaluateTradeForRecipient(withDifficulty('normal'), 0, 1, offer, request)
    const hard = evaluateTradeForRecipient(withDifficulty('hard'), 0, 1, offer, request)
    expect(hard.score).toBeLessThan(normal.score)
    expect(normal.score).toBeLessThan(easy.score)
  })

  it.each(['easy', 'normal', 'hard'] as const)('%s: pays in the last round no more than a street adds to the net worth', (difficulty) => {
    const base = tradeFixture()
    const players = base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty } : player)
    const [parkPlace, boardwalk] = [propertyIndex(base, 'Park Place'), propertyIndex(base, 'Boardwalk')]
    const answer = (round: number, cash: number) => tradeRefusal({ ...base, players, owners: { [parkPlace]: 1, [boardwalk]: 0 }, roundLimit: 10, round }, 0, 1, { ...empty, properties: [boardwalk] }, { ...empty, cash })
    expect(answer(10, 401)).toBe('unfavourable')
    expect(answer(10, 300)).toBeNull()
    expect(answer(2, 700)).toBeNull()
  })

  it.each(['easy', 'normal', 'hard'] as const)('%s: blames a whole colour only when the other player would get one', (difficulty) => {
    const base = tradeFixture()
    const players = base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty } : player)
    const [mediterranean, baltic] = [propertyIndex(base, 'Mediterranean Avenue'), propertyIndex(base, 'Baltic Avenue')]
    const ask = (owners: Record<number, number>) => tradeRefusal({ ...base, players, owners }, 0, 1, { ...empty, cash: 100 }, { ...empty, properties: [baltic] })
    expect(ask({ [mediterranean]: 1, [baltic]: 1 })).toBe('unfavourable')
    expect(ask({ [mediterranean]: 0, [baltic]: 1 })).toBe('monopolyRisk')
  })
})
