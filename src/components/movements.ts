import type { GameEvent } from '../game/events'

type MoveEvent = Extract<GameEvent, { type: 'playerMoved' }>
type CardEvent = Extract<GameEvent, { type: 'cardDrawn' }>
export type Movement = { event: MoveEvent; card?: CardEvent }

/** A piece waits on a card space; `resume` is missing when it goes on by itself. */
export type CardStop = { card: CardEvent; resume?: () => void }

/** The moves after the event `since`, each with the card that caused it. */
export function getMovements(events: readonly GameEvent[], since: number): Movement[] {
  const movements: Movement[] = []
  let card: CardEvent | undefined
  for (const event of events) {
    if (event.id <= since) continue
    if (event.type === 'cardDrawn') card = event
    if (event.type !== 'playerMoved') continue
    movements.push({ event, card: event.viaCard ? card : undefined })
    card = undefined
  }
  return movements
}
