import type { GameEvent } from '../game/events'

type BuildingEvent = Extract<GameEvent, { type: 'buildingChanged' }>

/**
 * The houses or hotels that went up one after another and end with this event: one tap can build on
 * every street of a colour, and that is one piece of news, not three. The same goes for streets that are cleared.
 */
export function buildingRun(events: readonly GameEvent[], last: GameEvent): BuildingEvent[] {
  if (last.type !== 'buildingChanged') return []
  const run = [last]
  if (last.action === 'soldBuilding' && last.nextLevel !== null) return run
  for (let index = events.lastIndexOf(last) - 1; index >= 0; index--) {
    const event = events[index]
    if (event.type !== 'buildingChanged' || event.actorId !== last.actorId || event.action !== last.action || event.nextLevel !== last.nextLevel || event.turn !== last.turn) break
    run.unshift(event)
  }
  return run
}
