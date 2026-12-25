import { describe, expect, it } from 'vitest'
import { getAdvice } from './advice'
import { advanceComputerState } from './ai/driver'
import { createGame, mortgageProperty, pass, proposeTrade, rejectTrade, rollAndMove } from './rules'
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

  it('stays with its advice once the money is there', () => {
    // Boardwalk completes the dark blues; two railroads bring in $200.
    const start = createGame(['Ann', 'Bob', 'Cid'])
    const game: GameState = { ...start, phase: 'decision', owners: { 37: 0, 5: 0, 15: 0 }, players: start.players.map((player) => player.id === 0 ? { ...player, cash: 350, position: 39 } : player) }
    expect(getAdvice(game)).toEqual({ type: 'raise', auction: true })
    expect(getAdvice(mortgageProperty(game, 5))).toEqual({ type: 'pass', reason: 'auction' })
    const noAuctions: GameState = { ...game, houseRules: ['noAuctions'] }
    expect(getAdvice(noAuctions)).toEqual({ type: 'raise', auction: false })
    expect(getAdvice(mortgageProperty(noAuctions, 5))).toEqual({ type: 'buy', reason: 'completes' })
  })

  it('tells to buy when the money is enough for the space, but not for a bid', () => {
    const start = createGame(['Ann', 'Bob', 'Cid'])
    const game: GameState = { ...start, phase: 'decision', owners: { 1: 0, 5: 0, 13: 0 }, players: start.players.map((player) => player.id === 0 ? { ...player, cash: 40, position: 3 } : player) }
    expect(getAdvice(game)).toEqual({ type: 'raise', auction: true })
    expect(getAdvice(mortgageProperty(game, 13))).toEqual({ type: 'buy', reason: 'completes' })
    expect(getAdvice(mortgageProperty(mortgageProperty(game, 13), 5))).toEqual({ type: 'pass', reason: 'auction' })
  })

  it('tells to raise the money and buy when there are no auctions', () => {
    expect(getAdvice({ ...deciding({ 8: 0, 9: 0, 5: 0 }, 40), houseRules: ['noAuctions'] })).toEqual({ type: 'raise', auction: false })
  })

  it('does not send anybody to an auction with too little to bid', () => {
    // A hard computer keeps $180 in an auction, and the railroad brings the cash to $140 only.
    expect(getAdvice(deciding({ 8: 0, 9: 0, 5: 0 }, 40))).toEqual({ type: 'pass' })
    expect(getAdvice(deciding({ 8: 0, 5: 0 }, 40))).toEqual({ type: 'pass' })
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
    // After the third try the bail is due and the player moves: no cash is saved, and rents wait outside.
    const lastTry = { ...jailed, players: jailed.players.map((player) => player.id === 0 ? { ...player, jailAttempts: 2 } : player) }
    expect(getAdvice(withCash(lastTry, 60))).toEqual({ type: 'jail', action: 'rollForDoubles', reason: 'last' })
    const owners = Object.fromEntries([1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 24, 25].map((index) => [index, 1]))
    expect(getAdvice({ ...jailed, owners })).toEqual({ type: 'jail', action: 'rollForDoubles', reason: 'safe' })
    // A held card costs nothing, so it is not kept for the cash.
    const withCard: GameState = { ...jailed, owners, players: jailed.players.map((player) => player.id === 0 ? { ...player, cash: 40, jailFreeCards: ['chance'] } : player) }
    expect(getAdvice(withCard)).toEqual({ type: 'jail', action: 'rollForDoubles', reason: 'safe' })
  })

  it('reminds of building at the end of a turn', () => {
    const own = { ...deciding({ 1: 0, 3: 0 }), phase: 'endTurn' as const }
    expect(getAdvice(own)).toEqual({ type: 'build', propertyIndex: 3, building: 'house' })
    expect(getAdvice({ ...own, buildings: { 1: 4, 3: 4 } })).toMatchObject({ type: 'build', building: 'hotel' })
    expect(getAdvice({ ...own, buildings: { 1: 'hotel', 3: 'hotel' } })).toBeNull()
    // The hotel comes first, as for a computer.
    const both = { ...own, owners: { 1: 0, 3: 0, 37: 0, 39: 0 }, buildings: { 37: 4, 39: 4 } as const, players: own.players.map((player) => ({ ...player, cash: 5000 })) }
    const advice = getAdvice(both)
    expect(advice).toMatchObject({ type: 'build', building: 'hotel' })
    const next = advanceComputerState({ ...both, players: both.players.map((player) => player.id === 0 ? { ...player, controller: 'computer', difficulty: 'hard' } : player) }, () => 0.5)
    expect(advice?.type === 'build' && next.buildings[advice.propertyIndex]).toBe('hotel')
  })

  it('is never given for a computer, and changes nothing', () => {
    const game = deciding()
    const before = JSON.stringify(game)
    getAdvice(game)
    expect(JSON.stringify(game)).toBe(before)
    expect(getAdvice({ ...game, players: game.players.map((player) => ({ ...player, controller: 'computer', difficulty: 'normal' })) })).toBeNull()
  })
})

describe('advice about trades', () => {
  const table = (owners: Record<number, number>, controllers: readonly ('human' | 'computer')[], over: Partial<GameState> = {}): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cid'])
    return { ...base, phase: 'endTurn', owners, players: base.players.map((player, index) => controllers[index] === 'computer' ? { ...player, controller: 'computer', difficulty: 'normal' } : player), ...over }
  }

  it('proposes one that brings a whole colour, and that a computer accepts', () => {
    const game = table({ 6: 0, 8: 0, 9: 1 }, ['human', 'computer', 'human'])
    const advice = getAdvice(game)
    expect(advice).toMatchObject({ type: 'trade', proposal: { recipientId: 1, request: { properties: [9] } } })
    if (advice?.type !== 'trade') return
    const { recipientId, offer, request } = advice.proposal
    const proposed = proposeTrade(game, 0, recipientId, offer, request)
    expect(advanceComputerState(proposed).owners[9]).toBe(0)
    // After a refusal the same trade is not proposed again at once.
    expect(getAdvice(rejectTrade(proposed, 1))).toBeNull()
  })

  it('puts the trade for a whole colour before building', () => {
    const own = { 1: 0, 3: 0 }
    expect(getAdvice(table({ ...own, 6: 0, 8: 0, 9: 1 }, ['human', 'computer', 'human']))?.type).toBe('trade')
    expect(getAdvice(table({ ...own, 6: 0, 8: 1, 9: 2 }, ['human', 'computer', 'computer']))?.type).toBe('build')
  })

  it('never tells one person to propose what it tells the other to reject', () => {
    let seed = 5
    const random = (limit: number) => { seed = (seed * 48271) % 2147483647; return seed % limit }
    const streets = [1, 3, 6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24, 26, 27, 29, 5, 15, 25, 12, 28]
    let proposals = 0
    for (let round = 0; round < 400; round++) {
      const game = table(Object.fromEntries(streets.filter(() => random(10) > 0).map((street) => [street, random(3)])), ['human', 'human', 'human'])
      const dealt = { ...game, players: game.players.map((player) => ({ ...player, cash: 100 + random(2000) })) }
      const advice = getAdvice(dealt)
      if (advice?.type !== 'trade') continue
      proposals++
      const { recipientId, offer, request } = advice.proposal
      expect(getAdvice(proposeTrade(dealt, 0, recipientId, offer, request))).toEqual({ type: 'answer', reason: 'worth' })
    }
    expect(proposals).toBeGreaterThan(100)
    // The last light blue alone is worth more to its owner than anybody should pay.
    expect(getAdvice(table({ 6: 0, 8: 0, 9: 1 }, ['human', 'human', 'human']))).toBeNull()
  })

  it('tells what to answer, and why', () => {
    const answer = (cash: number, proposer: 'human' | 'computer', owners: Record<number, number> = { 5: 1, 6: 0, 8: 0, 9: 1 }, property = 5) => {
      const game = table(owners, [proposer, 'human', 'human'])
      return getAdvice(proposeTrade(game, 0, 1, { cash, properties: [], jailFreeCards: [] }, { cash: 0, properties: [property], jailFreeCards: [] }))
    }
    expect(answer(50, 'human')).toEqual({ type: 'answer', reason: 'unfavourable' })
    expect(answer(900, 'human')).toEqual({ type: 'answer', reason: 'worth' })
    // The last light blue would give Ann the whole colour.
    expect(answer(150, 'human', undefined, 9)).toEqual({ type: 'answer', reason: 'monopolyRisk' })
    // Only a computer can be asked for more.
    expect(answer(900, 'computer')).toEqual({ type: 'answer', reason: 'askMore' })
    const last = proposeTrade(table({ 5: 1 }, ['computer', 'human', 'human']), 0, 1, { cash: 900, properties: [], jailFreeCards: [] }, { cash: 0, properties: [5], jailFreeCards: [] })
    expect(getAdvice({ ...last, trade: { ...last.trade!, answer: 'lastWord' } })).toEqual({ type: 'answer', reason: 'worth' })
    // A computer decides for itself.
    const toComputer = proposeTrade(table({ 5: 1 }, ['human', 'computer', 'human']), 0, 1, { cash: 900, properties: [], jailFreeCards: [] }, { cash: 0, properties: [5], jailFreeCards: [] })
    expect(getAdvice(toComputer)).toBeNull()
  })
})
