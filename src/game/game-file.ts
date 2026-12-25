import { readGameSave, saveGame } from './persistence'
import { PLAYER_COLORS } from './rules'
import type { GameState } from './state'

/** A long game takes well under a megabyte; anything bigger is some other file. */
export const GAME_FILE_LIMIT = 5_000_000
const NAME_LENGTH = 20

export type GameFileReadResult = { status: 'loaded'; game: GameState } | { status: 'invalid' | 'unsupported-version' }

/** The text of a file with the whole game, the same as the save in the browser; null when the game cannot be saved. */
export function writeGameFile(game: GameState): string | null {
  let text: string | null = null
  const saved = saveGame(game, { getItem: () => text, setItem: (_key, value) => { text = value }, removeItem: () => { text = null } })
  return saved ? text : null
}

/** Reads a file somebody picked. It can come from anywhere, so it has to pass every check of a save. */
export function readGameFile(text: string): GameFileReadResult {
  if (text.length > GAME_FILE_LIMIT) return { status: 'invalid' }
  // Some apps that pass a text file on put a byte order mark in front of it.
  const read = readGameSave({ getItem: () => text.replace(/^\uFEFF/, ''), setItem: () => {}, removeItem: () => {} })
  if (read.status !== 'loaded') return { status: read.status === 'unsupported-version' ? read.status : 'invalid' }
  // The new game form allows no longer names and no other colours.
  const players = read.game.players.map((player, seat) => ({ ...player, name: player.name.trim().slice(0, NAME_LENGTH).trim(), color: PLAYER_COLORS[seat] }))
  return { status: 'loaded', game: { ...read.game, players } }
}

export function gameFileName(now: Date): string {
  const part = (value: number) => String(value).padStart(2, '0')
  return `monopoly-${now.getFullYear()}-${part(now.getMonth() + 1)}-${part(now.getDate())}.txt`
}
