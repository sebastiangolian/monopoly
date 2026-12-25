import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import { getTurnRecap } from './turnRecap'

type Draft = GameEvent extends infer Event ? Event extends GameEvent ? Omit<Event, 'id' | 'turn'> : never : never
const played = (drafts: Draft[], change: Partial<GameState> = {}): GameState => ({
  ...createGame(['Ann', 'Bob', 'Cid']),
  events: drafts.map((draft, index) => ({ ...draft, id: index + 1, turn: 1 }) as GameEvent),
  ...change,
})
const started: Draft = { actorId: null, type: 'gameStarted', playerIds: [0, 1, 2] }
const ended = (actorId: number, nextPlayerId: number): Draft => ({ actorId, type: 'turnEnded', nextPlayerId, phase: 'roll' })
const moved = (actorId: number, to: number): Draft => ({ actorId, type: 'playerMoved', from: 0, to, steps: to, viaCard: false, passedGo: false, salary: 0 })
const bought = (actorId: number, propertyIndex: number): Draft => ({ actorId, type: 'propertyPurchased', propertyIndex, price: 100 })
const rent = (debtorId: number, creditorId: number): Draft => ({ actorId: debtorId, type: 'rentPaid', propertyIndex: 1, debtorId, creditorId, amount: 20, paid: 20, unpaid: 0 })
const summary = (game: GameState) => getTurnRecap(game).map(({ playerId, event }) => [playerId, event.type])

describe('getTurnRecap', () => {
  it('names the most telling event of every turn since the current player played', () => {
    const game = played([started, moved(0, 3), bought(0, 3), ended(0, 1), moved(1, 6), bought(1, 6), ended(1, 2), moved(2, 10), ended(2, 0)])
    expect(summary(game)).toEqual([[1, 'propertyPurchased'], [2, 'playerMoved']])
  })

  it('stops at the current player\'s own last turn', () => {
    const game = played([started, ended(0, 1), rent(1, 0), ended(1, 0), bought(0, 3), ended(0, 1), moved(1, 8), ended(1, 0)])
    expect(summary(game)).toEqual([[1, 'playerMoved']])
  })

  it('credits a trade to the player who got streets', () => {
    const assets = (cash: number, properties: number[]) => ({ cash, properties, jailFreeCards: [] })
    const trade = (offer: ReturnType<typeof assets>, request: ReturnType<typeof assets>): Draft => ({ actorId: 2, type: 'trade', action: 'accepted', proposerId: 1, recipientId: 2, offer, request })
    expect(summary(played([started, ended(0, 1), trade(assets(300, []), assets(0, [6])), ended(1, 0)]))).toEqual([[1, 'trade']])
    expect(summary(played([started, ended(0, 1), trade(assets(0, [6]), assets(300, [])), ended(1, 0)]))).toEqual([[2, 'trade']])
  })

  it('gives the first turn to the player who won the roll for it', () => {
    const opened: Draft = { actorId: null, type: 'gameStarted', playerIds: [0, 1, 2], opening: { playerId: 2, total: 11 } }
    expect(summary(played([opened, bought(2, 3), ended(2, 0)]))).toEqual([[2, 'propertyPurchased']])
  })

  it('prefers a completed colour to anything that happened later in the turn', () => {
    const game = played([started, ended(0, 1), bought(1, 3), rent(1, 0), ended(1, 0)], { owners: { 1: 1, 3: 1 } })
    expect(getTurnRecap(game)).toMatchObject([{ playerId: 1, event: { type: 'propertyPurchased' }, colours: [{ playerId: 1, group: 'brown' }] }])
  })

  it('credits a colour only to the event that completed it', () => {
    const assets = (cash: number, properties: number[]) => ({ cash, properties, jailFreeCards: [] })
    const sold: Draft = { actorId: 1, type: 'trade', action: 'accepted', proposerId: 2, recipientId: 1, offer: assets(0, [1]), request: assets(200, []) }
    const game = played([started, ended(0, 1), bought(1, 3), ended(1, 2), sold, ended(2, 0)], { owners: { 1: 1, 3: 1 } })
    expect(getTurnRecap(game).map(({ colours }) => colours?.length)).toEqual([0, 1])
  })

  it('marks the lines beyond three that matter least', () => {
    const assets = (properties: number[]) => ({ cash: 0, properties, jailFreeCards: [] })
    const swap: Draft = { actorId: 1, type: 'trade', action: 'accepted', proposerId: 1, recipientId: 2, offer: assets([29]), request: assets([24]) }
    const four = createGame(['Ann', 'Bob', 'Cid', 'Dan'])
    const game = played([{ ...started, playerIds: [0, 1, 2, 3] } as Draft, ended(0, 1), swap, ended(1, 2), moved(2, 10), ended(2, 3), bought(3, 12), ended(3, 0)],
      { players: four.players, owners: { 21: 1, 23: 1, 24: 1, 26: 2, 27: 2, 29: 2, 12: 3 } })
    expect(summary(game)).toEqual([[1, 'trade'], [2, 'trade'], [2, 'playerMoved'], [3, 'propertyPurchased']])
    expect(getTurnRecap(game).map(({ extra }) => extra)).toEqual([undefined, undefined, true, undefined])
  })

  it('has a line for each of five others and never more', () => {
    const six = createGame(['Ann', 'Bob', 'Cid', 'Dan', 'Eve', 'Fay'])
    const assets = (properties: number[]) => ({ cash: 0, properties, jailFreeCards: [] })
    const swap: Draft = { actorId: 5, type: 'trade', action: 'accepted', proposerId: 5, recipientId: 1, offer: assets([29]), request: assets([24]) }
    const turns = (last: Draft) => played([{ ...started, playerIds: [0, 1, 2, 3, 4, 5] } as Draft, ended(0, 1), moved(1, 10), ended(1, 2), moved(2, 10), ended(2, 3), bought(3, 12), ended(3, 4), moved(4, 20), ended(4, 5), last, ended(5, 0)],
      { players: six.players, owners: { 21: 5, 23: 5, 24: 5, 26: 1, 27: 1, 29: 1, 12: 3 } })
    expect(getTurnRecap(turns(moved(5, 7))).map(({ playerId, extra }) => [playerId, extra])).toEqual([[1, true], [2, true], [3, undefined], [4, undefined], [5, undefined]])
    // The swap gives two players a whole colour: the oldest move makes room.
    expect(summary(turns(swap))).toEqual([[2, 'playerMoved'], [3, 'propertyPurchased'], [4, 'playerMoved'], [5, 'trade'], [1, 'trade']])
  })

  it('gives both sides a line when a swap completes a colour for each', () => {
    const assets = (properties: number[]) => ({ cash: 0, properties, jailFreeCards: [] })
    const swap: Draft = { actorId: 2, type: 'trade', action: 'accepted', proposerId: 1, recipientId: 2, offer: assets([29]), request: assets([24]) }
    const game = played([started, ended(0, 1), swap, ended(1, 0)], { owners: { 21: 1, 23: 1, 24: 1, 26: 2, 27: 2, 29: 2 } })
    expect(summary(game)).toEqual([[1, 'trade'], [2, 'trade']])
  })

  it('credits an auction to its winner', () => {
    const game = played([started, ended(0, 1), moved(1, 6), { actorId: 1, type: 'auction', action: 'won', propertyIndex: 6, bidderId: 2, amount: 30 }, ended(1, 0)])
    expect(summary(game)).toEqual([[2, 'auction']])
  })

  const roll = (actorId: number): Draft => ({ actorId, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' })
  const bankrupt = (debtorId: number): Draft => ({ actorId: debtorId, type: 'bankruptcy', debtorId, creditorId: null, cashTransferred: 0, propertyIndices: [], jailFreeCardsReturned: [] })

  it('tells every colour completed in one turn, as in the auctions after a bankruptcy', () => {
    const won = (bidderId: number, propertyIndex: number): Draft => ({ actorId: bidderId, type: 'auction', action: 'won', bidderId, propertyIndex, amount: 100 })
    const four = createGame(['Ann', 'Bob', 'Cid', 'Dan'])
    const game = played([started, ended(0, 1), roll(1), bankrupt(1), won(2, 3), won(3, 9), roll(2), ended(2, 3), roll(3), ended(3, 0)],
      { players: four.players, owners: { 1: 2, 3: 2, 6: 3, 8: 3, 9: 3 } })
    expect(getTurnRecap(game).filter(({ colours }) => colours?.length).map(({ playerId, colours }) => [playerId, colours?.map(({ group }) => group)])).toEqual([[2, ['brown']], [3, ['lightBlue']]])
  })

  it('starts the next turn after a bankruptcy, which has no turnEnded event', () => {
    const beforeMine = [started, bought(0, 3), ended(0, 1), bought(1, 6), ended(1, 2), bankrupt(2)]
    expect(summary(played(beforeMine))).toEqual([[1, 'propertyPurchased'], [2, 'bankruptcy']])
    const nextRound = [...beforeMine, roll(0), moved(0, 5), ended(0, 1), moved(1, 8), ended(1, 0)]
    expect(summary(played(nextRound))).toEqual([[1, 'playerMoved']])
  })

  it('keeps the turn of the player after a bankrupt one', () => {
    const game = played([started, ended(0, 1), bankrupt(1), moved(2, 8), bought(2, 8), ended(2, 0)])
    expect(summary(game)).toEqual([[1, 'bankruptcy'], [2, 'propertyPurchased']])
  })

  it('tells the whole rent when the player raised the money first', () => {
    const short: Draft = { actorId: 1, type: 'rentPaid', propertyIndex: 1, debtorId: 1, creditorId: 0, amount: 50, paid: 10, unpaid: 40 }
    const settled: Draft = { actorId: 1, type: 'debt', action: 'settled', debtorId: 1, creditorId: 0, amount: 40, paid: 40 }
    expect(getTurnRecap(played([started, ended(0, 1), short, settled, ended(1, 0)]))[0].paid).toBe(50)
    expect(getTurnRecap(played([started, ended(0, 1), rent(1, 0), ended(1, 0)]))[0].paid).toBe(20)
  })

  it('shows the card, not each payment, when the players pay each other', () => {
    const pay = (debtorId: number): Draft => ({ actorId: debtorId, type: 'payment', reason: 'card', debtorId, creditorId: 1, amount: 10, paid: 10, unpaid: 0 })
    const game = played([started, ended(0, 1), { actorId: 1, type: 'cardDrawn', deck: 'chance', cardId: 0 }, pay(0), pay(2), ended(1, 0)])
    expect(summary(game)).toEqual([[1, 'cardDrawn']])
  })

  it('stays while the player builds or trades before the roll', () => {
    const game = played([started, ended(0, 1), bought(1, 6), ended(1, 0), { actorId: 0, type: 'propertyFinancing', action: 'mortgaged', propertyIndex: 3, amount: 30 }])
    expect(summary(game)).toEqual([[1, 'propertyPurchased']])
  })

  it('is empty on the first turn, after the player acted and while a computer plays', () => {
    expect(getTurnRecap(played([started]))).toEqual([])
    const turns = [started, ended(0, 1), bought(1, 6), ended(1, 0)]
    expect(getTurnRecap(played([...turns, roll(0), moved(0, 4)]))).toEqual([])
    expect(getTurnRecap(played(turns, { phase: 'endTurn' }))).toEqual([])
    const computer = played(turns)
    computer.players = computer.players.map((player, index) => (index === 0 ? { ...player, controller: 'computer' } : player))
    expect(getTurnRecap(computer)).toEqual([])
  })
})
