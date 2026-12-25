import type { GameEvent } from '../game/events'

/** The players an event is about: who acted, paid, was paid or traded. The end of a turn tells nothing about a player. */
export function eventPlayers(event: GameEvent): (number | null | undefined)[] {
  switch (event.type) {
    case 'gameStarted':
    case 'turnEnded': return []
    case 'rentPaid':
    case 'payment':
    case 'debt':
    case 'bankruptcy': return [event.debtorId, event.creditorId]
    case 'auction': return [event.bidderId ?? event.actorId]
    case 'rentWaived': return [event.actorId, event.ownerId]
    case 'trade': return [event.proposerId, event.recipientId]
    case 'gameWon': return [event.winnerId]
    default: return [event.actorId]
  }
}
