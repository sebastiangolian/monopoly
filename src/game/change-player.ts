import { recordEvent } from './rules'
import type { ComputerDifficulty, GameState, PlayerController } from './state'

export const PLAYER_NAME_LENGTH = 20

export type PlayerChange = { name: string; controller: PlayerController; difficulty: ComputerDifficulty }

/** A game needs somebody to watch it: the last person cannot hand over to a computer. */
export function isLastPerson(game: GameState, playerId: number): boolean {
  const people = game.players.filter((player) => player.controller === 'human' && !player.bankrupt)
  return people.length === 1 && people[0].id === playerId
}

/** True for the name of another player; two players with one name cannot be told apart in the log. */
export function isNameTaken(game: GameState, playerId: number, name: string): boolean {
  const same = (other: string) => other.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase()
  const own = game.players.find(({ id }) => id === playerId)
  return !(own && same(own.name)) && game.players.some((player) => player.id !== playerId && same(player.name))
}

/**
 * Somebody has to leave, comes back or takes over from a computer. The seat keeps its money, spaces and turn;
 * a decision that waits is then made by whoever plays now. Without a name, or with one in use, the old one stays.
 */
export function changePlayer(game: GameState, playerId: number, { name, controller, difficulty }: PlayerChange): GameState {
  const player = game.players.find(({ id }) => id === playerId)
  if (!player || player.bankrupt || game.phase === 'gameOver') return game
  if (controller === 'computer' && isLastPerson(game, playerId)) return game
  const wanted = name.trim().slice(0, PLAYER_NAME_LENGTH).trim()
  const changed = {
    ...player,
    name: isNameTaken(game, playerId, wanted) ? player.name : wanted || player.name,
    controller,
    difficulty: controller === 'computer' ? difficulty : null,
  }
  if (changed.name === player.name && changed.controller === player.controller && changed.difficulty === player.difficulty) return game
  // In the log, and so that another window or a file can tell which moment of the game is the later one.
  return recordEvent(
    { ...game, players: game.players.map((other) => other.id === playerId ? changed : other) },
    { type: 'playerChanged', name: changed.name, previousName: player.name, controller, previousController: player.controller },
    playerId,
  )
}
