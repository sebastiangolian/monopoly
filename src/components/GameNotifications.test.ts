import { describe, expect, it } from 'vitest'
import notificationsSource from './GameNotifications.tsx?raw'
import type { GameEvent } from '../game/events'
import { GAME_NOTIFICATION_DURATION_MS, isNotifiableGameEvent } from './GameNotifications'

const event = (type: GameEvent['type']): GameEvent =>
  ({ id: 2, turn: 1, actorId: 0, type } as GameEvent)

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
    expect(isNotifiableGameEvent(event(type))).toBe(true)
  })

  it.each(['diceRolled', 'playerMoved', 'trade', 'gameStarted', 'purchaseDeclined'] as const)(
    'does not interrupt play for the %s event',
    (type) => {
      expect(isNotifiableGameEvent(event(type))).toBe(false)
    },
  )
})

describe('ordered notification queue', () => {\n  it('queues every unseen notifiable event rather than only the latest event', () => {\n    expect(notificationsSource).toContain('events.filter((event) => event.id > lastSeenId.current)')\n    expect(notificationsSource).toContain('setQueue((pending) => [...pending, ...notifications])')\n  })\n\n  it('holds queued announcements while token movement is pending', () => {\n    expect(notificationsSource).toContain('if (movementPending || current || queue.length === 0) return')\n    expect(notificationsSource).toContain('aria-live="polite"')\n  })\n})\n\ndescribe('accessible game announcements', () => {
  it('uses a short-lived notification while keeping the full event in persistent history', () => {
    expect(GAME_NOTIFICATION_DURATION_MS).toBe(4200)
    expect(isNotifiableGameEvent(event('propertyPurchased'))).toBe(true)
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
  it('keeps one polite live region mounted and cleans up its expiry timer', () => {
    expect(notificationsSource).toContain('role="status" aria-live="polite"')
    expect(notificationsSource).toContain("className={message ? 'game-notification' : 'sr-only'}")
    expect(notificationsSource).not.toContain('key={eventId')
    expect(notificationsSource).toContain('window.clearTimeout(timeout)')
    expect(notificationsSource).toContain('events.filter((event) => event.id > lastSeenId.current)')
    expect(notificationsSource).toContain('setQueue((pending) => [...pending, ...notifications])')
    expect(notificationsSource).toContain('if (movementPending || current || queue.length === 0) return')
    expect(notificationsSource).toContain('movementPending={isTokenMoving || hasUnpresentedMovement}')
  })
})
