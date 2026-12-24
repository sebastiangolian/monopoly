import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'

export type TurnRecapEntry = { playerId: number; event: GameEvent }

/** How much an event tells about a turn; 0 is not worth a line. */
function weight(event: GameEvent): number {
  switch (event.type) {
    case 'bankruptcy': return 9
    case 'rentPaid':
    case 'propertyPurchased': return 7
    case 'auction': return event.action === 'won' ? 8 : 0
    case 'trade': return event.action === 'accepted' ? 8 : 0
    case 'buildingChanged': return 6
    case 'jail': return event.action === 'sent' ? 6 : 3
    case 'taxPaid':
    case 'payment': return 5
    case 'propertyFinancing': return 4
    case 'cardDrawn':
    case 'cashCollected': return 4
    case 'playerMoved': return 1
    default: return 0
  }
}

/** The player an event is about, which is not always the one whose turn it is. */
function subject(event: GameEvent): number | null {
  switch (event.type) {
    case 'bankruptcy':
    case 'rentPaid':
    case 'payment': return event.debtorId
    case 'auction': return event.bidderId ?? null
    case 'trade': return event.recipientId
    default: return event.actorId
  }
}

/**
 * What the others did since the current player's last turn, one entry per turn, oldest first.
 * Only at the start of a person's turn: later their own moves matter more.
 */
export function getTurnRecap(game: GameState): TurnRecapEntry[] {
  const events = game.events ?? []
  const current = game.players[game.current]
  if (!current || current.controller === 'computer' || (game.phase !== 'roll' && game.phase !== 'jail')) return []
  if (events.at(-1)?.type !== 'turnEnded') return []

  const recap: TurnRecapEntry[] = []
  let best: GameEvent | null = null
  for (let index = events.length - 2; index >= 0; index -= 1) {
    const event = events[index]
    if (event.type === 'turnEnded' || event.type === 'gameStarted') {
      // This event opened the turn whose events were just read.
      const turnOf = event.type === 'turnEnded' ? event.nextPlayerId : game.players[0].id
      if (turnOf === current.id) break
      const playerId = best && subject(best)
      if (best && playerId !== null) recap.unshift({ playerId, event: best })
      best = null
    } else if (weight(event) > (best ? weight(best) : 0)) {
      best = event
    }
  }
  return recap
}
