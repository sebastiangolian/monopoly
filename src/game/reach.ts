import type { GameState } from './state'

const SPACES = 40
/** Two dice: 36 throws, of which one gives 2, two give 3, six give 7 and one gives 12. */
const THROWS = 36

export type Visitor = { playerId: number; percent: number }

/**
 * Who can come to a space with the total of their next roll, and how likely it is.
 * The owner is left out, because nothing happens then, and so is a player in Jail, who first has to get out.
 */
export function getVisitors(game: Pick<GameState, 'players' | 'owners'>, index: number): Visitor[] {
  return game.players.flatMap((player) => {
    if (player.bankrupt || player.inJail || game.owners[index] === player.id) return []
    const steps = (index - player.position + SPACES) % SPACES
    return steps < 2 || steps > 12 ? [] : [{ playerId: player.id, percent: Math.round((6 - Math.abs(steps - 7)) * 100 / THROWS) }]
  })
}
