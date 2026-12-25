import type { Edition } from '../editions/types'

/** What a player with a head start gets on top of the usual cash: a third of it, $500 on the classic board. */
export function getHeadStart(edition: Edition): number {
  return Math.round(edition.economy.startingCash / 3)
}

/** The seats with a head start from any list; without unknown and repeated entries. */
export function readHeadStart(value: unknown, seats: number): number[] {
  return Array.isArray(value) ? Array.from({ length: seats }, (_, seat) => seat).filter((seat) => value.includes(seat)) : []
}
