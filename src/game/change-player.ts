import type { ComputerDifficulty, GameState, PlayerController } from './state'

export const PLAYER_NAME_LENGTH = 20

export type PlayerChange = { name: string; controller: PlayerController; difficulty: ComputerDifficulty }

/** A game needs somebody to watch it: the last person cannot hand over to a computer. */
export function isLastPerson(game: GameState, playerId: number): boolean {
  const people = game.players.filter((player) => player.controller === 'human' && !player.bankrupt)
  return people.length === 1 && people[0].id === playerId
}

/**
 * Somebody has to leave, comes back or takes over from a computer. The seat keeps its money, spaces and turn;
 * a decision that waits is then made by whoever plays now. Without a name the old one stays.
 */
export function changePlayer(game: GameState, playerId: number, { name, controller, difficulty }: PlayerChange): GameState {
  const player = game.players.find(({ id }) => id === playerId)
  if (!player || player.bankrupt || game.phase === 'gameOver') return game
  if (controller === 'computer' && isLastPerson(game, playerId)) return game
  const changed = {
    ...player,
    name: name.trim().slice(0, PLAYER_NAME_LENGTH).trim() || player.name,
    controller,
    difficulty: controller === 'computer' ? difficulty : null,
  }
  if (changed.name === player.name && changed.controller === player.controller && changed.difficulty === player.difficulty) return game
  return { ...game, players: game.players.map((other) => other.id === playerId ? changed : other) }
}
