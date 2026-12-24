import { describe, expect, it } from 'vitest'
import type { GameEvent, GameEventPayload } from '../game/events'
import { getVibration } from './vibration'

const event = (payload: GameEventPayload, id = 1) => ({ id, turn: 1, actorId: 0, ...payload }) as GameEvent
const rent = event({ type: 'rentPaid', propertyIndex: 1, debtorId: 0, creditorId: 1, amount: 2, paid: 2, unpaid: 0 })
const turn = event({ type: 'turnEnded', nextPlayerId: 1, phase: 'roll' })

describe('getVibration', () => {
  it('picks the most important of several events', () => {
    expect(getVibration([rent, turn])).toEqual(getVibration([rent]))
    expect(getVibration([turn, event({ type: 'gameWon', winnerId: 0 })])).toHaveLength(5)
  })

  it('stays still for moves and declined purchases', () => {
    expect(getVibration([])).toBeNull()
    expect(getVibration([event({ type: 'purchaseDeclined', propertyIndex: 1 })])).toBeNull()
  })

  it('never lasts longer than half a second', () => {
    for (const events of [[rent], [turn], [event({ type: 'gameWon', winnerId: 0 })], [event({ type: 'cardDrawn', deck: 'chance', cardId: 1 })]]) {
      expect(getVibration(events)!.reduce((total, part) => total + part, 0)).toBeLessThanOrEqual(500)
    }
  })
})
