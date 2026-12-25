import { recordEvent } from './rules'
import type { GameState } from './state'

/** One move a person can take back: the game before and after it. */
export type Move = { before: GameState; after: GameState }

/** What a person bought, built, sold or mortgaged just now. Dice, cards and auctions cannot be taken back: they showed something new. */
const REVERSIBLE = new Set(['propertyPurchased', 'buildingChanged', 'propertyFinancing'])

/** True when nothing but purchases, buildings and mortgages happened between the two moments. */
export function isReversible({ before, after }: Move): boolean {
  const events = (after.events ?? []).slice(before.events?.length ?? 0)
  return events.length > 0 && events.every((event) => REVERSIBLE.has(event.type)) &&
    (before.events ?? []).every((event, index) => after.events?.[index] === event)
}

/**
 * The game before the move. In the log one line takes the place of the move, so that the statistics do not count
 * it, and another window still sees that something has happened.
 */
export function takeBack({ before, after }: Move): GameState {
  return recordEvent(before, { type: 'undone' }, after.events?.at(-1)?.actorId ?? null)
}
