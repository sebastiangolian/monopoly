import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import { getGroupMove, getPropertyMoves, ownsWholeColour } from './propertyMoves'

// Ann owns both brown streets (1 and 3) and a railroad (5); Bob owns 6.
const game = (change: Partial<GameState> = {}): GameState => ({ ...createGame(['Ann', 'Bob']), owners: { 1: 0, 3: 0, 5: 0, 6: 1 }, ...change })
const keys = (state: GameState, index: number) => getPropertyMoves(state, index, 'en').map(({ key }) => key)

describe('getPropertyMoves', () => {
  it('offers building on a whole colour group, with the real price', () => {
    const [build, mortgage] = getPropertyMoves(game(), 1, 'en')
    expect([build.key, build.label]).toEqual(['build-house', 'Build house — $50'])
    expect([mortgage.key, mortgage.label]).toEqual(['mortgage', 'Mortgage — $30'])
    expect(build.change(game()).buildings).toEqual({ 1: 1 })
  })

  it('follows the rules: even building, hotels, and no mortgage under buildings', () => {
    expect(keys(game({ buildings: { 1: 1 } }), 1)).toEqual([])
    expect(keys(game({ buildings: { 1: 1 } }), 3)).toEqual(['build-house'])
    expect(keys(game({ buildings: { 1: 4, 3: 4 } }), 1)).toEqual(['build-hotel'])
    expect(keys(game({ mortgaged: [5] }), 5)).toEqual(['unmortgage'])
  })

  it('offers nothing on the property of others and in a computer\'s turn', () => {
    expect(keys(game(), 6)).toEqual([])
    const computer = game()
    computer.players = computer.players.map((player, index) => (index === 0 ? { ...player, controller: 'computer' } : player))
    expect(keys(computer, 1)).toEqual([])
  })

  it('sells buildings only to pay a debt', () => {
    const debt = game({ phase: 'debt', buildings: { 1: 1 }, debt: { debtorId: 0, creditorId: null, amount: 2000, reason: 'tax' } as GameState['debt'] })
    expect(keys(debt, 1)).toEqual(['sell'])
    expect(keys(game({ buildings: { 1: 1 } }), 1)).toEqual([])
  })
})

describe('ownsWholeColour', () => {
  it('needs every street of the colour in one hand; railroads have no colour', () => {
    expect([1, 3, 5, 6, 8].filter((index) => ownsWholeColour(game(), index))).toEqual([1, 3])
    expect(ownsWholeColour(game({ owners: { 1: 0, 3: 1 } }), 1)).toBe(false)
    expect(ownsWholeColour(game({ owners: {} }), 1)).toBe(false)
  })
})

describe('getGroupMove', () => {
  const label = (change: Partial<GameState> = {}, language: 'en' | 'pl' = 'en') => getGroupMove(game(change), 1, language)?.label

  it('puts one building on every street, with the price of them all', () => {
    expect(label()).toBe('Houses: +2 — $100')
    expect(label({}, 'pl')).toBe('Domy: +2 — $100')
    expect(getGroupMove(game(), 1, 'en')!.change(game()).buildings).toEqual({ 1: 1, 3: 1 })
    expect(label({ buildings: { 1: 4, 3: 4 } })).toBe('Hotels: +2 — $100')
  })

  it('leaves a single building to its own button', () => {
    expect(label({ buildings: { 1: 1 } })).toBeUndefined()
    expect(label({ buildings: { 1: 'hotel', 3: 4 } })).toBeUndefined()
  })

  it('builds all or nothing', () => {
    const poor = game()
    expect(label({ players: poor.players.map((player) => ({ ...player, cash: 99 })) })).toBeUndefined()
    // One house is left in the bank: the other 31 stand on Bob's streets.
    const taken = Object.fromEntries([6, 8, 9, 11, 13, 14, 16].map((street) => [street, 4 as const]))
    expect(label({ buildings: { ...taken, 18: 3 } })).toBeUndefined()
    expect(label({ mortgaged: [3] })).toBeUndefined()
    expect(label({ owners: { 1: 0, 3: 1 } })).toBeUndefined()
    expect(label({ buildings: { 1: 'hotel', 3: 'hotel' } })).toBeUndefined()
  })
})
