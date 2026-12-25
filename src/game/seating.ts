/** Seats in their new order: the entry at a place says which seat comes there. */
export type SeatOrder = readonly number[]

const seatsOf = (total: number) => Array.from({ length: total }, (_, seat) => seat)

/** The player at `seat` changes places with the neighbour at `other`. */
export function swapSeats(total: number, seat: number, other: number): SeatOrder {
  return seatsOf(total).map((place) => place === seat ? other : place === other ? seat : place)
}

/** The others move up. The one who left comes first among the empty seats: "Add player" brings them back. */
export function leaveSeat(total: number, count: number, seat: number): SeatOrder {
  const others = seatsOf(total).filter((place) => place !== seat)
  return [...others.slice(0, count - 1), seat, ...others.slice(count - 1)]
}

/** A list with one entry for each seat, in the new order. */
export function reseat<T>(entries: readonly T[], order: SeatOrder): T[] {
  return order.map((seat) => entries[seat])
}
