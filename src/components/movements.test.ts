import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import { getMovements } from './movements'

const moved = (id: number, viaCard = false) => ({ id, actorId: 0, type: 'playerMoved', from: 0, to: 1, steps: 1, viaCard, passedGo: false, salary: 0 }) as unknown as GameEvent
const drawn = (id: number, cardId: number) => ({ id, actorId: 0, type: 'cardDrawn', deck: 'chance', cardId }) as unknown as GameEvent

describe('getMovements', () => {
  it('gives every move the card that caused it, also when one card leads to another', () => {
    const events = [moved(1), drawn(2, 9), moved(3, true), drawn(4, 0), moved(5, true)]
    expect(getMovements(events, 0, 10).map(({ event, card }) => [event.id, card?.id])).toEqual([[1, undefined], [3, 2], [5, 4]])
  })

  it('leaves out old moves and does not blame a card for the next roll', () => {
    expect(getMovements([moved(1), drawn(2, 5), moved(3)], 1, 10).map(({ event, card }) => [event.id, card])).toEqual([[3, undefined]])
  })

  it('sends a piece to Jail in one leap, whoever sent it', () => {
    const sent = (id: number, reason: string) => ({ id, actorId: 0, type: 'jail', action: 'sent', reason }) as unknown as GameEvent
    const toJail = { ...moved(3, true), to: 10 } as GameEvent
    expect(getMovements([moved(1), sent(2, 'goToJail')], 0, 10).map(({ event, direct }) => [event.to, direct])).toEqual([[1, undefined], [10, true]])
    expect(getMovements([sent(1, 'threeDoubles')], 0, 10).map(({ event, direct }) => [event.to, direct])).toEqual([[10, true]])
    expect(getMovements([drawn(2, 9), toJail, sent(4, 'card')], 0, 10).map(({ event, card, direct }) => [event.to, card?.id, direct])).toEqual([[10, 2, true]])
  })
})
