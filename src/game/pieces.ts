import { MAX_PLAYERS } from './rules'

/** Playing pieces to choose from: car, sailing boat, rocket, cat, plane, duck, umbrella, top hat. */
export const PIECE_COUNT = 8

export function isPiece(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < PIECE_COUNT
}

/** A different piece for every seat: the chosen ones where they can be used, otherwise the piece of the seat or the first free one. */
export function piecesOfSeats(chosen: readonly unknown[] = []): number[] {
  const pieces: (number | undefined)[] = Array.from({ length: MAX_PLAYERS }, (_, seat) => {
    const piece = chosen[seat]
    return isPiece(piece) && chosen.indexOf(piece) === seat ? piece : undefined
  })
  for (let seat = 0; seat < MAX_PLAYERS; seat++) {
    pieces[seat] ??= pieces.includes(seat) ? Array.from({ length: PIECE_COUNT }, (_, piece) => piece).find((piece) => !pieces.includes(piece))! : seat
  }
  return pieces as number[]
}

/** The seat gets the piece; whoever had it gets the old one of the seat. */
export function choosePiece(pieces: readonly number[], seat: number, piece: number): number[] {
  return pieces.map((current, index) => index === seat ? piece : current === piece ? pieces[seat] : current)
}
