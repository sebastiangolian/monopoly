import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import {
  GAME_NOTIFICATION_DURATION_MS,
  canPresentNotification,
  getUnseenNotifiableEvents,
  isNotifiableGameEvent,
} from './GameNotifications'

const event = (id: number, type: GameEvent['type']): GameEvent =>
  ({ id, turn: 1, actorId: 0, type } as GameEvent)

describe('non-blocking game notification policy', () => {
  it.each([
    'propertyPurchased',
    'rentPaid',
    'cashCollected',
    'payment',
    'taxPaid',
    'cardDrawn',
    'jail',
    'auction',
    'debt',
    'bankruptcy',
    'propertyFinancing',
    'buildingChanged',
    'turnEnded',
    'gameWon',
  ] as const)('announces the %s event', (type) => {
    expect(isNotifiableGameEvent(event(2, type))).toBe(true)
  })

  it.each(['diceRolled', 'playerMoved', 'trade', 'gameStarted', 'purchaseDeclined'] as const)(
    'does not interrupt play for the %s event',
    (type) => {
      expect(isNotifiableGameEvent(event(2, type))).toBe(false)
    },
  )
})

describe('ordered notification queue policy', () => {
  it('selects every unseen notification in original event order and skips movement events', () => {
    const events = [
      event(1, 'gameStarted'),
      event(2, 'playerMoved'),
      event(3, 'cardDrawn'),
      event(4, 'playerMoved'),
      event(5, 'jail'),
      event(6, 'propertyPurchased'),
    ]

    expect(getUnseenNotifiableEvents(events, 2).map(({ id }) => id)).toEqual([3, 5, 6])
    expect(getUnseenNotifiableEvents(events, 5).map(({ id }) => id)).toEqual([6])
    expect(getUnseenNotifiableEvents(events, 6)).toEqual([])
  })

  it('does not present or announce a queued event while any token movement is pending', () => {
    expect(canPresentNotification(true, null, 2)).toBe(false)
    expect(canPresentNotification(false, null, 2)).toBe(true)
  })

  it('presents only one notification at a time', () => {
    const current = { eventId: 3, message: 'Card drawn' }
    expect(canPresentNotification(false, current, 1)).toBe(false)
    expect(canPresentNotification(false, null, 0)).toBe(false)
  })
})

describe('accessible game announcements', () => {
  it('uses a short-lived notification while keeping the full event in persistent history', () => {
    expect(GAME_NOTIFICATION_DURATION_MS).toBe(4200)
    expect(isNotifiableGameEvent(event(2, 'propertyPurchased'))).toBe(true)
  })

  it('never announces private trade proposals through the global notification channel', () => {
    const proposal = {
      id: 3,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [1], jailFreeCards: [] },
      request: { cash: 75, properties: [], jailFreeCards: [] },
    } as unknown as GameEvent
    expect(isNotifiableGameEvent(proposal)).toBe(false)
  })
})
