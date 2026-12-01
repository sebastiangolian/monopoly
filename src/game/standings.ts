import { SPACES } from '../board/spaces'
import type { GameState, Player } from './state'

export type FinalStanding = {
  rank: number
  player: Player
  cash: number
  propertyValue: number
  netWorth: number
}

/** Sum the purchase value of every board space currently owned by this player. */
export function calculatePropertyValue(
  playerId: number,
  owners: GameState['owners'],
): number {
  return Object.entries(owners).reduce((total, [spaceIndex, ownerId]) => {
    const space = SPACES[Number(spaceIndex)]
    return ownerId === playerId && space && (space.type === 'property' || space.type === 'railroad' || space.type === 'utility')
      ? total + space.price
      : total
  }, 0)
}

/** Net worth is remaining cash plus the purchase value of owned properties, railroads and utilities. */
export function calculateNetWorth(player: Player, owners: GameState['owners']): number {
  return player.cash + calculatePropertyValue(player.id, owners)
}

/**
 * Build final standings without removing or rewriting player records.
 * The winner is first; eliminated players follow in reverse elimination order.
 */
export function getFinalStandings(state: GameState): FinalStanding[] {
  const winner = state.players.find((player) => player.id === state.winnerId)
  const remaining = state.players.filter((player) => player.id !== winner?.id && !player.bankrupt)
  const bankruptById = new Map<number, Player>(
    state.players.filter((player) => player.bankrupt).map((player) => [player.id, player] as const),
  )
  const eliminated = [...state.eliminationOrder]
    .reverse()
    .map((id) => bankruptById.get(id))
    .filter((player): player is Player => player !== undefined)
  const recordedIds = new Set(eliminated.map((player) => player.id))
  const unrecordedEliminated = state.players.filter(
    (player) => player.bankrupt && !recordedIds.has(player.id),
  )
  const ordered = [
    ...(winner ? [winner] : []),
    ...remaining,
    ...eliminated,
    ...unrecordedEliminated,
  ]

  return ordered.map((player, index) => {
    const cash = player.cash
    const propertyValue = calculatePropertyValue(player.id, state.owners)
    return {
      rank: index + 1,
      player,
      cash,
      propertyValue,
      netWorth: cash + propertyValue,
    }
  })
}
