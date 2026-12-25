import { describe, expect, it } from 'vitest'
import { chooseAuctionBid } from './ai/auction-strategy'
import { advanceComputerState } from './ai/driver'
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

  it('offers nothing without properties or with enough cash', () => {
    expect(canRaiseMissing(short(399))).toBe(false)
    expect(canRaiseMissing(short(399, { owners: { 5: 0 }, mortgaged: [5] }))).toBe(false)
    expect(missingMoney(short(400))).toBeNull()
  })

  it('gives a hard computer the money to bid for the last street of its colour', () => {
    const start = short(150, { phase: 'roll', owners: { 37: 0, 5: 0, 15: 0, 1: 0, 3: 0, 25: 1 } })
    const hard = { ...start, players: start.players.map((player) => player.id === 0 ? { ...player, position: 36, controller: 'computer' as const, difficulty: 'hard' as const } : player) }
    let game = rollAndMove(hard, [1, 2])
    expect(game.phase).toBe('decision')
    // Two railroads of its own bring in $200; that is not enough, so nothing is mortgaged in vain.
    expect(advanceComputerState(game).mortgaged).toEqual([])
    game = { ...game, players: game.players.map((player) => player.id === 0 ? { ...player, cash: 210 } : player) }
    for (let step = 0; step < 3 && game.phase === 'decision'; step++) game = advanceComputerState(game, () => 0.5)
    expect(game.phase).toBe('auction')
    expect([...game.mortgaged].sort((a, b) => a - b)).toEqual([5, 15])
    expect(game.players[0].cash).toBe(410)
    const limit = (cash: number) => chooseAuctionBid({ ...game, auction: { ...game.auction!, currentBidderId: 0 }, players: game.players.map((player) => player.id === 0 ? { ...player, cash } : player) }, 0).maximumBid
    expect(limit(410)).toBe(limit(210) + 200)
  })

  it('does not let a hard computer mortgage in vain, nor decline what it cannot pay for', () => {
    // $40 and a railroad make $140: enough for Baltic Avenue, but not for a bid beyond the reserve of $180.
    const start = short(40, { phase: 'roll', owners: { 1: 0, 5: 0 } })
    const hard = { ...start, players: start.players.map((player) => player.id === 0 ? { ...player, position: 0, controller: 'computer' as const, difficulty: 'hard' as const } : player) }
    let game = advanceComputerState(rollAndMove(hard, [1, 2]), () => 0.5)
    expect(game).toMatchObject({ phase: 'auction', mortgaged: [] })
    expect(game.events?.some((event) => event.type === 'purchaseDeclined')).toBe(false)
    game = advanceComputerState(rollAndMove({ ...hard, owners: { 1: 1, 5: 0 }, houseRules: ['noAuctions'] }, [1, 2]), () => 0.5)
    expect(game.events?.find((event) => event.type === 'purchaseDeclined')).toMatchObject({ cannotAfford: true })
  })

  it('makes a hard computer mortgage as much as a bid needs, not only the price', () => {
    // $40 and States Avenue make $110: Baltic Avenue costs $60, but a bid needs $20 on top of the reserve of $180.
    const start = short(40, { phase: 'roll', owners: { 1: 0, 5: 0, 13: 0 } })
    const hard = { ...start, players: start.players.map((player) => player.id === 0 ? { ...player, position: 0, controller: 'computer' as const, difficulty: 'hard' as const } : player) }
    let game = advanceComputerState(rollAndMove(hard, [1, 2]), () => 0.5)
    expect([...game.mortgaged].sort((a, b) => a - b)).toEqual([5, 13])
    expect(game).toMatchObject({ phase: 'decision' })
    game = advanceComputerState(game, () => 0.5)
    expect(game.phase).toBe('auction')
    expect(chooseAuctionBid({ ...game, auction: { ...game.auction!, currentBidderId: 0 } }, 0).bid).not.toBeNull()
  })

  it('buys at once for a hard computer when there are no auctions', () => {
    const game = short(210, { owners: { 37: 0, 5: 0, 15: 0 }, houseRules: ['noAuctions'] })
    let hard: GameState = { ...game, players: game.players.map((player) => player.id === 0 ? { ...player, controller: 'computer' as const, difficulty: 'hard' as const } : player) }
    for (let step = 0; step < 3 && hard.phase === 'decision'; step++) hard = advanceComputerState(hard, () => 0.5)
    expect(hard.owners[39]).toBe(0)
    expect(hard.players[0].cash).toBe(10)
  })

  it('leaves the auction to the other computers', () => {
    const start = short(210, { phase: 'roll', owners: { 37: 0, 5: 0, 15: 0 } })
    const normal = { ...start, players: start.players.map((player) => player.id === 0 ? { ...player, position: 36, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    expect(rollAndMove(normal, [1, 2]).phase).toBe('auction')
  })

  it('brings in the bail, and never the property of someone else', () => {
    const game = short(20, { phase: 'jail', owners: { 5: 0, 15: 1 } })
    const jailed = { ...game, players: game.players.map((player, index) => index === 0 ? { ...player, position: 10, inJail: true } : player) }
    expect(missingMoney(jailed)).toBe(30)
    expect(mortgageProperty(jailed, 15)).toBe(jailed)
    expect(payBail(mortgageProperty(jailed, 5)).players[0]).toMatchObject({ cash: 70, inJail: false })
  })
})
