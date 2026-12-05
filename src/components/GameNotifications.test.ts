import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import {
  GAME_NOTIFICATION_DURATION_MS,
  canPresentNotification,
  collapseNotifications,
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

  it('does not present or announce a pending event while any token movement is pending', () => {
    const pending = { eventId: 3, message: 'Card drawn', skipped: 0 }
    expect(canPresentNotification(true, pending)).toBe(false)
    expect(canPresentNotification(false, pending)).toBe(true)
    expect(canPresentNotification(false, null)).toBe(false)
  })
})

describe('latest-only notification policy', () => {
  it('keeps only the newest event of a batch and counts the older ones', () => {
    const collapsed = collapseNotifications(null, [
      { eventId: 3, message: 'Ann paid rent' },
      { eventId: 5, message: 'Ann collected $200' },
      { eventId: 6, message: 'Turn ended. Bob is next.' },
    ])
    expect(collapsed).toEqual({ eventId: 6, message: 'Turn ended. Bob is next.', skipped: 2 })
  })

  it('counts a pending notification that is replaced before it was shown', () => {
    const pending = { eventId: 6, message: 'Turn ended. Bob is next.', skipped: 2 }
    expect(collapseNotifications(pending, [{ eventId: 9, message: 'Bob bought Oriental Avenue' }]))
      .toEqual({ eventId: 9, message: 'Bob bought Oriental Avenue', skipped: 3 })
  })

  it('keeps the pending notification when no new notifiable event arrives', () => {
    const pending = { eventId: 6, message: 'Turn ended. Bob is next.', skipped: 0 }
    expect(collapseNotifications(pending, [])).toBe(pending)
    expect(collapseNotifications(null, [])).toBeNull()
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
