import { describe, expect, it } from 'vitest'
import { buy, canRaiseMissing, createGame, missingMoney, mortgageProperty, payBail, rollAndMove, sellBuilding } from './rules'
import type { GameState } from './state'

/** Ann stands on Boardwalk ($400) with less than it costs. */
function short(cash: number, over: Partial<GameState> = {}): GameState {
  const game = createGame(['Ann', 'Bob'])
  return { ...game, phase: 'decision', players: game.players.map((player, index) => index === 0 ? { ...player, cash, position: 39 } : player), ...over }
}

describe('raising money for a purchase', () => {
  it('buys the space after a mortgage', () => {
    const game = short(350, { owners: { 5: 0 } })
    expect(missingMoney(game)).toBe(50)
    expect(canRaiseMissing(game)).toBe(true)
    const raised = mortgageProperty(game, 5)
    expect(missingMoney(raised)).toBeNull()
    expect(buy(raised).owners[39]).toBe(0)
    expect(buy(raised).players[0].cash).toBe(50)
  })

  it('asks whoever can raise the money, and auctions the space at once for everyone else', () => {
    const start = short(40, { phase: 'roll', owners: { 5: 0 } })
    const game = { ...start, players: start.players.map((player) => ({ ...player, position: 0 })) }
    // Oriental Avenue costs $100, and the railroad brings in exactly that.
    expect(rollAndMove(game, [2, 4]).phase).toBe('decision')
    expect(rollAndMove({ ...game, mortgaged: [5] }, [2, 4]).phase).toBe('auction')
    expect(rollAndMove({ ...game, players: game.players.map((player) => ({ ...player, controller: 'computer' as const })) }, [2, 4]).phase).toBe('auction')
  })

  it('counts buildings, and the streets below them', () => {
    // Two houses for $25 each, then two mortgages for $30 each.
    const built = { owners: { 1: 0, 3: 0 }, buildings: { 1: 1, 3: 1 } } as Partial<GameState>
    expect(canRaiseMissing(short(290, built))).toBe(true)
    expect(canRaiseMissing(short(289, built))).toBe(false)
    expect(sellBuilding(short(290, built), 1).players[0].cash).toBe(315)
  })

  it('offers nothing without properties, with enough cash, or to a computer', () => {
    expect(canRaiseMissing(short(399))).toBe(false)
    expect(canRaiseMissing(short(399, { owners: { 5: 0 }, mortgaged: [5] }))).toBe(false)
    expect(missingMoney(short(400))).toBeNull()
    const game = short(10)
    expect(missingMoney({ ...game, players: game.players.map((player) => ({ ...player, controller: 'computer' as const })) })).toBeNull()
  })

  it('brings in the bail, and never the property of someone else', () => {
    const game = short(20, { phase: 'jail', owners: { 5: 0, 15: 1 } })
    const jailed = { ...game, players: game.players.map((player, index) => index === 0 ? { ...player, position: 10, inJail: true } : player) }
    expect(missingMoney(jailed)).toBe(30)
    expect(mortgageProperty(jailed, 15)).toBe(jailed)
    expect(payBail(mortgageProperty(jailed, 5)).players[0]).toMatchObject({ cash: 70, inJail: false })
  })
})
