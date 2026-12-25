import { describe, expect, it } from 'vitest'
import { advanceComputerState } from './ai/driver'
import { validateGameState } from './persistence'
import { acceptTrade, counterTrade, createGame, getCounterTable, proposeTrade, rejectTrade, rollAndMove } from './rules'
import type { GameState, TradeAssets } from './state'

const nothing: TradeAssets = { cash: 0, properties: [], jailFreeCards: [] }
/** Ann asks Bob for Reading Railroad (5) and offers $100. */
function offered(over: Partial<GameState> = {}): GameState {
  const game = { ...createGame(['Ann', 'Bob', 'Cid']), owners: { 5: 1, 15: 0, 6: 0 }, ...over }
  return proposeTrade(game, game.debt?.debtorId ?? 0, 1, { ...nothing, cash: 100 }, { ...nothing, properties: [5] })
}
const wanted: TradeAssets = { ...nothing, properties: [15], cash: 50 }

describe('a counter-offer', () => {
  it('turns the table: the first player decides, and the turn goes on where it was', () => {
    const game = offered()
    const countered = counterTrade(game, { ...nothing, properties: [5] }, wanted)
    expect(countered).toMatchObject({ phase: 'trade', current: 0, trade: { proposerId: 1, recipientId: 0, resumePhase: 'roll' } })
    expect(countered.events?.slice(-2).map((event) => event.type === 'trade' && [event.action, event.proposerId])).toEqual([['rejected', 0], ['proposed', 1]])
    expect(validateGameState(countered)).toBe(true)
    const accepted = acceptTrade(countered, 0)
    expect(accepted).toMatchObject({ phase: 'roll', current: 0, trade: null, owners: { 5: 0, 15: 1, 6: 0 } })
    expect(accepted.players.map(({ cash }) => cash)).toEqual([1450, 1550, 1500])
    expect(rejectTrade(countered, 0)).toMatchObject({ phase: 'roll', owners: { 5: 1, 15: 0 }, trade: null })
    // It can be answered with another one.
    expect(counterTrade(countered, { ...nothing, cash: 200 }, { ...nothing, properties: [5] })).toMatchObject({ phase: 'trade', trade: { proposerId: 0, recipientId: 1 } })
  })

  it('with the same terms is a yes', () => {
    const accepted = counterTrade(offered(), { ...nothing, properties: [5] }, { ...nothing, cash: 100 })
    expect(accepted).toMatchObject({ phase: 'roll', owners: { 5: 0 }, trade: null })
  })

  it('keeps the rules of every offer', () => {
    const game = offered()
    for (const [offer, request] of [[nothing, nothing], [{ ...nothing, properties: [6] }, wanted], [{ ...nothing, cash: 1501 }, wanted], [{ ...nothing, properties: [5] }, { ...nothing, cash: 1501 }]] as const) {
      expect(counterTrade(game, offer, request)).toBe(game)
    }
    expect(getCounterTable(createGame(['Ann', 'Bob']))).toBeNull()
  })

  it('helps to pay a debt', () => {
    const base = createGame(['Ann', 'Bob', 'Cid'])
    const game = offered({ phase: 'debt', debt: { debtorId: 0, creditorId: 2, amount: 130 }, debtResumePhase: 'endTurn', players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player) })
    expect(game.trade?.resumePhase).toBe('debt')
    const countered = counterTrade(game, { ...nothing, cash: 60 }, { ...nothing, properties: [6] })
    expect(validateGameState(countered)).toBe(true)
    const paid = acceptTrade(countered, 0)
    expect(paid).toMatchObject({ phase: 'endTurn', debt: null, owners: { 5: 1, 6: 1 } })
    expect(paid.players.map(({ cash }) => cash)).toEqual([30, 1440, 1630])
    expect(rejectTrade(countered, 0)).toMatchObject({ phase: 'debt', debt: { amount: 130 } })
  })

  it('is judged by a computer like any other offer, and never made by one', () => {
    const computer = (state: GameState, id: number): GameState => ({ ...state, players: state.players.map((player) => player.id === id ? { ...player, controller: 'computer', difficulty: 'normal' } : player) })
    const game = computer(offered(), 0)
    const greedy = counterTrade(game, { ...nothing, cash: 1 }, { ...nothing, properties: [15, 6] })
    expect(advanceComputerState(greedy)).toMatchObject({ phase: 'roll', owners: { 15: 0, 6: 0 }, trade: null })
    const generous = counterTrade(game, { ...nothing, cash: 700 }, { ...nothing, properties: [6] })
    expect(advanceComputerState(generous)).toMatchObject({ phase: 'roll', owners: { 6: 1 }, trade: null })
    expect(getCounterTable(computer(offered(), 1))).toBeNull()
  })

  it('is a yes when a computer gets at least what it has offered itself', () => {
    // A hard computer with two light blues offers a price for the third that it would refuse from a person.
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base, phase: 'endTurn', owners: { 6: 0, 8: 0, 9: 1, 12: 1, 15: 0 },
      players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer', difficulty: 'hard' } : player),
    }
    const offer = advanceComputerState(game, () => 0.5)
    expect(offer).toMatchObject({ phase: 'trade', trade: { proposerId: 0, recipientId: 1, request: { properties: [9] } } })
    const sum = offer.trade!.offer.cash - offer.trade!.request.cash
    expect(sum).toBeGreaterThan(200)
    const give: TradeAssets = { ...nothing, properties: [9] }
    const answer = (goods: TradeAssets, cash: number) => counterTrade(offer, goods, { ...nothing, cash, properties: offer.trade!.offer.properties })
    for (const cash of [sum, sum - 10]) {
      const accepted = answer(give, cash)
      expect(accepted).toMatchObject({ phase: 'endTurn', trade: null, owners: { 9: 0 } })
      expect(accepted.players[1].cash).toBe(1500 + cash)
      expect(validateGameState(accepted)).toBe(true)
    }
    expect(answer({ ...give, properties: [9, 12] }, sum)).toMatchObject({ phase: 'endTurn', owners: { 9: 0, 12: 0 } })
    // More than that is for the computer to judge, and so is a mortgaged space on top.
    expect(answer(give, sum + 10)).toMatchObject({ phase: 'trade', trade: { proposerId: 1, recipientId: 0 } })
    expect(counterTrade({ ...offer, mortgaged: [12] }, { ...give, properties: [9, 12] }, { ...nothing, cash: sum })).toMatchObject({ phase: 'trade' })
    expect(counterTrade(offer, give, { ...nothing, cash: sum, properties: [15] })).toMatchObject({ phase: 'trade' })
  })

  it('never makes or loses money, whatever is offered', () => {
    let seed = 7
    const random = (limit: number) => { seed = (seed * 48271) % 2147483647; return seed % limit }
    let game: GameState = { ...createGame(['Ann', 'Bob', 'Cid']), owners: { 5: 1, 15: 0, 6: 0, 12: 2, 25: 1, 28: 0 }, mortgaged: [25] }
    let made = 0
    for (let step = 0; step < 4000; step++) {
      const assets = (id: number): TradeAssets => ({ ...nothing, cash: random(3) ? 0 : random(300), properties: Object.keys(game.owners).map(Number).filter((index) => game.owners[index] === id && random(2)) })
      const total = game.players.reduce((sum, player) => sum + player.cash, 0)
      if (game.phase === 'trade') {
        const { proposerId, recipientId } = game.trade!
        const next = random(3) ? counterTrade(game, assets(recipientId), assets(proposerId)) : random(2) ? acceptTrade(game, recipientId) : rejectTrade(game, recipientId)
        if (next !== game && next.phase === 'trade') made++
        game = next
      } else {
        game = proposeTrade({ ...game, phase: 'roll' }, 0, 1 + random(2), assets(0), assets(1 + random(2)))
      }
      // Only the interest for a mortgaged space goes to the bank.
      expect(total - game.players.reduce((sum, player) => sum + player.cash, 0)).toBeGreaterThanOrEqual(0)
      expect(total - game.players.reduce((sum, player) => sum + player.cash, 0)).toBeLessThanOrEqual(10)
      if (step % 100 === 0 && game.phase !== 'debt') expect(validateGameState(game)).toBe(true)
      if (game.phase === 'debt') break
      if ((game.events?.length ?? 0) > 400) game = { ...game, events: game.events!.slice(0, 1) }
    }
    expect(made).toBeGreaterThan(100)
    expect(rollAndMove(game.phase === 'roll' ? game : { ...game, phase: 'roll', trade: null }, [1, 2])).not.toBe(game)
  })
})
