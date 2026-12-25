import { describe, expect, it } from 'vitest'
import { getAdvice } from './advice'
import { createGame, pass, rollAndMove } from './rules'
import type { GameState } from './state'

/** Ann stands on Oriental Avenue (6) and may buy it; Vermont (8) and Connecticut (9) belong with it. */
const deciding = (owners: Record<number, number> = {}, cash = 1500): GameState => {
  const game = createGame(['Ann', 'Bob', 'Cid'])
  return rollAndMove({ ...game, owners, players: game.players.map((player) => player.id === 0 ? { ...player, cash } : player) }, [2, 4])
}
const withCash = (game: GameState, cash: number): GameState => ({ ...game, players: game.players.map((player) => player.id === 0 ? { ...player, cash } : player) })

describe('advice for beginners', () => {
  it('says why a space is worth buying', () => {
    expect(getAdvice(deciding())).toEqual({ type: 'buy', reason: 'rent' })
    expect(getAdvice(deciding({ 8: 0 }))).toEqual({ type: 'buy', reason: 'collects' })
    expect(getAdvice(deciding({ 8: 0, 9: 0 }))).toEqual({ type: 'buy', reason: 'completes' })
    expect(getAdvice(deciding({ 8: 2, 9: 2 }))).toEqual({ type: 'buy', reason: 'blocks', playerId: 2 })
    expect(getAdvice(deciding({ 8: 1, 9: 2 }))).toEqual({ type: 'buy', reason: 'rent' })
  })

  it('tells to pass when too little cash would be left, and nothing when there is no choice', () => {
    expect(getAdvice(deciding({}, 150))).toEqual({ type: 'pass' })
    expect(getAdvice(createGame(['Ann', 'Bob']))).toBeNull()
  })

  it('names the most to bid, and when to stop', () => {
    const auction = pass(deciding())
    const bidder = auction.auction!.currentBidderId!
    const advice = getAdvice(auction)
    expect(advice).toMatchObject({ type: 'bid' })
    const limit = advice?.type === 'bid' ? advice.limit : 0
    expect(limit).toBeGreaterThan(100)
    expect(getAdvice({ ...auction, auction: { ...auction.auction!, currentBid: limit } })).toEqual({ type: 'dropOut', reason: 'value' })
    const poor = { ...auction, players: auction.players.map((player) => player.id === bidder ? { ...player, cash: 100 } : player) }
    expect(getAdvice(poor)).toEqual({ type: 'dropOut', reason: 'cash' })
  })

  it('knows when to leave Jail', () => {
    const game = createGame(['Ann', 'Bob', 'Cid'])
    const jailed: GameState = { ...game, phase: 'jail', players: game.players.map((player) => player.id === 0 ? { ...player, inJail: true, position: 10 } : player) }
    expect(getAdvice(jailed)).toEqual({ type: 'jail', action: 'payBail' })
    expect(getAdvice(withCash(jailed, 60))).toEqual({ type: 'jail', action: 'rollForDoubles', reason: 'cash' })
    const owners = Object.fromEntries([1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 24, 25].map((index) => [index, 1]))
    expect(getAdvice({ ...jailed, owners })).toEqual({ type: 'jail', action: 'rollForDoubles', reason: 'safe' })
  })

  it('reminds of building at the end of a turn', () => {
    const own = { ...deciding({ 1: 0, 3: 0 }), phase: 'endTurn' as const }
    expect(getAdvice(own)).toEqual({ type: 'build', propertyIndex: 3, building: 'house' })
    expect(getAdvice({ ...own, buildings: { 1: 4, 3: 4 } })).toMatchObject({ type: 'build', building: 'hotel' })
    expect(getAdvice({ ...own, buildings: { 1: 'hotel', 3: 'hotel' } })).toBeNull()
  })

  it('is never given for a computer, and changes nothing', () => {
    const game = deciding()
    const before = JSON.stringify(game)
    getAdvice(game)
    expect(JSON.stringify(game)).toBe(before)
    expect(getAdvice({ ...game, players: game.players.map((player) => ({ ...player, controller: 'computer', difficulty: 'normal' })) })).toBeNull()
  })
})
