import { getEdition } from '../editions'
import { calculateRent, isRentWaived } from './rules'
import type { GameState } from './state'

const SPACES = 40
const THROWS = 36
/** Two dice: of the 36 throws one gives 2, two give 3, six give 7 and one gives 12. */
const waysToThrow = (total: number) => total < 2 || total > 12 ? 0 : 6 - Math.abs(total - 7)
const toPercent = (ways: number) => Math.round(ways * 100 / THROWS)

export type Visitor = { playerId: number; percent: number }

/**
 * Who can come to a space with the total of their next roll, and how likely it is.
 * The owner is left out, because nothing happens then, and so is a player in Jail, who first has to get out.
 */
export function getVisitors(game: Pick<GameState, 'players' | 'owners'>, index: number): Visitor[] {
  return game.players.flatMap((player) => {
    if (player.bankrupt || player.inJail || game.owners[index] === player.id) return []
    const ways = waysToThrow((index - player.position + SPACES) % SPACES)
    return ways === 0 ? [] : [{ playerId: player.id, percent: toPercent(ways) }]
  })
}

export type NextRollRisk = { percent: number; highest: number }

/**
 * How likely the player's next roll costs more rent or tax than `cash`, and the most it can cost.
 * The salary for passing GO on the way counts as cash; what a card may bring does not count.
 */
export function getNextRollRisk(game: GameState, playerId: number, cash: number): NextRollRisk | null {
  const player = game.players.find(({ id }) => id === playerId)
  if (!player || player.inJail) return null
  const edition = getEdition(game.editionId)
  let ways = 0
  let highest = 0
  for (let total = 2; total <= 12; total++) {
    const target = (player.position + total) % SPACES
    const tax = edition.spaces[target].space.type !== 'tax' ? 0 : target === 4 ? edition.economy.incomeTax : edition.economy.luxuryTax
    const rent = game.owners[target] === playerId || isRentWaived(game, target) ? 0
      : calculateRent(target, game.owners, total, game.mortgaged, game.buildings, edition)
    if (tax + rent <= cash + (target < player.position ? edition.economy.goSalary : 0)) continue
    ways += waysToThrow(total)
    highest = Math.max(highest, tax + rent)
  }
  return ways === 0 ? null : { percent: toPercent(ways), highest }
}
