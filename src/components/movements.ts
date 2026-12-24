import type { GameEvent } from '../game/events'

type MoveEvent = Extract<GameEvent, { type: 'playerMoved' }>
type CardEvent = Extract<GameEvent, { type: 'cardDrawn' }>
/** `direct`: the piece goes to Jail in one leap, not along the board and over GO. */
export type Movement = { event: MoveEvent; card?: CardEvent; direct?: boolean }

/** A piece waits on a card space; `resume` is missing when it goes on by itself. */
export type CardStop = { card: CardEvent; resume?: () => void }

/** True for an event that takes a piece to another space. */
export function movesPiece(event: GameEvent): boolean {
  return event.type === 'playerMoved' || (event.type === 'jail' && event.action === 'sent')
}

/** The moves after the event `since`, each with the card that caused it. */
export function getMovements(events: readonly GameEvent[], since: number, jail: number): Movement[] {
  const movements: Movement[] = []
  let card: CardEvent | undefined
  for (const event of events) {
    if (event.id <= since) continue
    if (event.type === 'cardDrawn') card = event
    if (event.type === 'jail' && event.action === 'sent') {
      // A card records its own move to Jail; "Go To Jail" and three doubles only say where the piece is.
      const last = movements[movements.length - 1]
      if (event.reason === 'card' && last?.event.to === jail) last.direct = true
      else movements.push({ event: { id: event.id, turn: event.turn, actorId: event.actorId, type: 'playerMoved', from: jail, to: jail, steps: 0, viaCard: false, passedGo: false, salary: 0 }, direct: true })
      continue
    }
    if (event.type !== 'playerMoved') continue
    movements.push({ event, card: event.viaCard ? card : undefined })
    card = undefined
  }
  return movements
}
