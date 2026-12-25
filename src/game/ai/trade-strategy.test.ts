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

  it.each(['easy', 'normal', 'hard'] as const)('%s: pays no more than a street adds to the net worth once nobody else moves any more', (difficulty) => {
    const base = tradeFixture()
    const players = base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty } : player)
    const [parkPlace, boardwalk] = [propertyIndex(base, 'Park Place'), propertyIndex(base, 'Boardwalk')]
    const answer = (round: number, cash: number) => tradeRefusal({ ...base, players, owners: { [parkPlace]: 1, [boardwalk]: 0 }, roundLimit: 10, round, current: players.length - 1 }, 0, 1, { ...empty, properties: [boardwalk] }, { ...empty, cash })
    expect(answer(10, 401)).toBe('unfavourable')
    expect(answer(10, 300)).toBeNull()
    expect(answer(2, 700)).toBeNull()
  })

  it.each(['easy', 'normal', 'hard'] as const)('%s: pays nothing for swapping like for like, in either direction', (difficulty) => {
    const base = tradeFixture()
    const players = base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty } : player)
    for (const [others, one, two] of [[[15, 25], 5, 35], [[], 12, 28], [[], 37, 39], [[16], 18, 19]] as const) {
      const pays = (mine: number, theirs: number) => {
        const owners = { ...Object.fromEntries(others.map((index) => [index, 1])), [mine]: 1, [theirs]: 0 }
        let cash = 0
        while (tradeRefusal({ ...base, players, owners }, 0, 1, { ...empty, properties: [theirs] }, { ...empty, properties: [mine], cash: cash + 1 }) === null) cash++
        // What the other player has to add before the computer agrees.
        let added = 0
        while (cash === 0 && tradeRefusal({ ...base, players, owners }, 0, 1, { ...empty, properties: [theirs], cash: added }, { ...empty, properties: [mine] }) !== null) added++
        return cash - added
      }
      expect(pays(one, two) + pays(two, one), `${one} for ${two} and back`).toBeLessThanOrEqual(0)
    }
  })

  it.each(['easy', 'normal', 'hard'] as const)('%s: asks more for the last street of a colour while others still move in the last round', (difficulty) => {
    const base = createGame(['Ann', 'Bob', 'Cid', 'Dan'])
    const players = base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty } : player)
    const price = (current: number) => {
      let cash = 0
      while (tradeRefusal({ ...base, players, owners: { 16: 0, 18: 0, 19: 1 }, roundLimit: 10, round: 10, current }, 0, 1, { ...empty, cash }, { ...empty, properties: [19] }) !== null) cash++
      return cash
    }
    expect(price(0)).toBeGreaterThan(price(2))
    expect(price(0)).toBeGreaterThan(price(3) + 50)
  })

  it.each(['easy', 'normal', 'hard'] as const)('%s: pays nothing for a Get Out of Jail Free card that nobody can use any more', (difficulty) => {
    const base = tradeFixture()
    const players = base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty } : player)
    const buys = (round: number, cash: number) => tradeRefusal({ ...base, players, roundLimit: 10, round, current: players.length - 1 }, 0, 1, { ...empty, jailFreeCards: ['chance'] }, { ...empty, cash }) === null
    expect(buys(2, 200)).toBe(true)
    expect(buys(10, 1)).toBe(false)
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
