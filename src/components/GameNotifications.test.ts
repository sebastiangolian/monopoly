import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import { isNotifiableGameEvent } from './GameNotifications'

const event = (value: Partial<GameEvent> & Pick<GameEvent, 'type'>): GameEvent =>
  ({ id: 2, turn: 1, actorId: 0, ...value } as GameEvent)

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
    expect(isNotifiableGameEvent(event({ type }))).toBe(true)
  })

  it.each(['diceRolled', 'playerMoved', 'trade', 'gameStarted', 'purchaseDeclined'] as const)(
    'does not interrupt play for the %s event',
    (type) => {
      expect(isNotifiableGameEvent(event({ type }))).toBe(false)
    },
  )
})
