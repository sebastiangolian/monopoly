import type { GameEvent } from '../game/events'

/** Cash that changed hands; null stands for the bank. */
export type MoneyMove = { from: number | null; to: number | null; amount: number }

/** The payment behind an event, if there was one. */
export function getMoneyMove(event: GameEvent): MoneyMove | null {
  const move = ((): MoneyMove | null => {
    switch (event.type) {
      case 'rentPaid':
      case 'payment': return { from: event.debtorId, to: event.creditorId, amount: event.paid }
      case 'taxPaid': return { from: event.actorId, to: null, amount: event.paid }
      case 'cashCollected': return { from: null, to: event.actorId, amount: event.amount }
      case 'propertyPurchased': return { from: event.actorId, to: null, amount: event.price }
      case 'auction': return event.action === 'won' && event.bidderId !== undefined
        ? { from: event.bidderId, to: null, amount: event.amount ?? 0 }
        : null
      case 'propertyFinancing': return event.action === 'mortgaged'
        ? { from: null, to: event.actorId, amount: event.amount }
        : { from: event.actorId, to: null, amount: event.amount }
      case 'buildingChanged': return event.action === 'soldBuilding'
        ? { from: null, to: event.actorId, amount: event.amount }
        : { from: event.actorId, to: null, amount: event.amount }
      default: return null
    }
  })()
  return move && move.amount > 0 ? move : null
}

/** What every player gained or lost between two snapshots of their cash. */
export function getCashChanges(previous: ReadonlyMap<number, number>, players: ReadonlyArray<{ id: number; cash: number }>): Map<number, number> {
  const changes = new Map<number, number>()
  for (const { id, cash } of players) {
    const before = previous.get(id)
    if (before !== undefined && before !== cash) changes.set(id, cash - before)
  }
  return changes
}
