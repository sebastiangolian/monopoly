import { calculateNetWorth } from '../game/rules'
import type { GameState } from '../game/state'

/** Everyone's net worth from the start to the end of the game; null for a game that was not followed from its start. */
export function netWorthSeries(game: GameState): number[][] | null {
  if (!game.worthHistory?.length) return null
  const final = game.players.map(({ id }) => calculateNetWorth(game, id))
  const points = game.worthHistory.map((round) => [...round])
  // A game that ends in the middle of a round ends with a point of its own.
  if (points[points.length - 1].some((worth, seat) => worth !== final[seat])) points.push(final)
  return points
}

/** A round number at or above the highest value that divides into two clean halves. */
export function niceMaximum(highest: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(highest, 10)))
  return [1, 2, 3, 4, 5, 6, 8, 10].map((factor) => factor * step).find((candidate) => candidate >= highest) ?? 10 * step
}

/** Moves labels apart that would lie on each other; positions and gap share one unit. The order stays. */
export function spread(positions: readonly number[], gap: number, limit: number): number[] {
  const order = positions.map((_, index) => index).sort((a, b) => positions[a] - positions[b])
  const result = [...positions]
  order.forEach((index, place) => { if (place > 0) result[index] = Math.max(result[index], result[order[place - 1]] + gap) })
  for (let place = order.length - 1, highest = limit; place >= 0; place--, highest -= gap) {
    result[order[place]] = Math.min(result[order[place]], highest)
  }
  return result
}
