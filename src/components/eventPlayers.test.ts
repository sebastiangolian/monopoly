import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import { eventPlayers } from './eventPlayers'

const base = { id: 1, turn: 1, actorId: 0 }

describe('eventPlayers', () => {
  it('names both sides of a payment, a trade and a bankruptcy', () => {
    expect(eventPlayers({ ...base, type: 'rentPaid', propertyIndex: 1, debtorId: 0, creditorId: 2, amount: 2, paid: 2, unpaid: 0 })).toEqual([0, 2])
    expect(eventPlayers({ ...base, type: 'trade', action: 'accepted', proposerId: 1, recipientId: 0 })).toEqual([1, 0])
    expect(eventPlayers({ ...base, type: 'bankruptcy', debtorId: 1, creditorId: null, cashTransferred: 0, propertyIndices: [], jailFreeCardsReturned: [] })).toEqual([1, null])
  })

  it('names the bidder of an auction and the player who acted otherwise', () => {
    expect(eventPlayers({ ...base, type: 'auction', action: 'bid', propertyIndex: 1, bidderId: 3, amount: 10 })).toEqual([3])
    expect(eventPlayers({ ...base, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' })).toEqual([0])
  })

  it('leaves out what is about nobody', () => {
    expect(eventPlayers({ ...base, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' })).toEqual([])
    expect(eventPlayers({ ...base, actorId: null, type: 'gameStarted', playerIds: [0, 1] } as GameEvent)).toEqual([])
  })
})
