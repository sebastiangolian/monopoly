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

  it('credits an auction to its winner', () => {
    const game = played([started, ended(0, 1), moved(1, 6), { actorId: 1, type: 'auction', action: 'won', propertyIndex: 6, bidderId: 2, amount: 30 }, ended(1, 0)])
    expect(summary(game)).toEqual([[2, 'auction']])
  })

  it('is empty on the first turn, after the player acted and while a computer plays', () => {
    expect(getTurnRecap(played([started]))).toEqual([])
    const turns = [started, ended(0, 1), bought(1, 6), ended(1, 0)]
    expect(getTurnRecap(played([...turns, moved(0, 4)]))).toEqual([])
    expect(getTurnRecap(played(turns, { phase: 'endTurn' }))).toEqual([])
    const computer = played(turns)
    computer.players = computer.players.map((player, index) => (index === 0 ? { ...player, controller: 'computer' } : player))
    expect(getTurnRecap(computer)).toEqual([])
  })
})
