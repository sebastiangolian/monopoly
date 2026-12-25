import { EDITIONS } from '../editions'
import { isPiece } from './pieces'
import { calculateFinalStandings, MAX_PLAYERS, MIN_PLAYERS } from './rules'
import type { GameState } from './state'

export const FINISHED_GAMES_STORAGE_KEY = 'monopoly-finished-games'
/** Enough to look back on, small enough never to compete with the save for storage. */
export const MAX_FINISHED_GAMES = 30

export type FinishedGamePlayer = {
  name: string
  /** Position at the table, which gives the colour, and the piece unless one was chosen. */
  seat: number
  piece?: number
  computer: boolean
  netWorth: number
  bankrupt: boolean
}

export type FinishedGame = {
  /** Tells games apart, so a reload or a second window does not add one twice. */
  key: string
  /** Milliseconds since 1970. */
  finishedAt: number
  editionId: string
  rounds: number
  /** The winner first. */
  players: FinishedGamePlayer[]
}

type HistoryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const defaultStorage = () => (typeof window === 'undefined' ? undefined : window.localStorage)

export function summarizeFinishedGame(game: GameState, finishedAt: number): FinishedGame {
  const seat = (id: number) => game.players.findIndex((player) => player.id === id)
  return {
    key: [game.editionId, game.randomState, game.events?.length ?? 0, game.winnerId, ...game.players.map(({ name }) => name)].join('|'),
    finishedAt,
    editionId: game.editionId,
    rounds: game.round ?? 1,
    players: calculateFinalStandings(game).map(({ playerId, playerName, netWorth, bankrupt }) => ({
      name: playerName, seat: seat(playerId), computer: game.players[seat(playerId)]?.controller === 'computer', netWorth, bankrupt, piece: game.players[seat(playerId)]?.piece,
    })),
  }
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0

function isFinishedGame(value: unknown): value is FinishedGame {
  if (typeof value !== 'object' || value === null) return false
  const { key, finishedAt, editionId, rounds, players } = value as Record<string, unknown>
  return typeof key === 'string' && isCount(finishedAt) && isCount(rounds) &&
    typeof editionId === 'string' && Object.hasOwn(EDITIONS, editionId) &&
    Array.isArray(players) && players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS &&
    players.every((player: unknown) => {
      if (typeof player !== 'object' || player === null) return false
      const { name, seat, piece, computer, netWorth, bankrupt } = player as Record<string, unknown>
      return typeof name === 'string' && isCount(seat) && seat < MAX_PLAYERS && (piece === undefined || isPiece(piece)) && typeof computer === 'boolean' && isCount(netWorth) && typeof bankrupt === 'boolean'
    })
}

/** The finished games of this device, newest first. An entry that cannot be read is left out, the others stay. */
export function readFinishedGames(storage?: HistoryStorage): FinishedGame[] {
  try {
    const stored: unknown = JSON.parse((storage ?? defaultStorage())?.getItem(FINISHED_GAMES_STORAGE_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter(isFinishedGame).slice(0, MAX_FINISHED_GAMES) : []
  } catch {
    return []
  }
}

export function recordFinishedGame(game: GameState, finishedAt = Date.now(), storage?: HistoryStorage): void {
  if (game.phase !== 'gameOver') return
  try {
    const entry = summarizeFinishedGame(game, finishedAt)
    const games = readFinishedGames(storage)
    if (games.some(({ key }) => key === entry.key)) return
    ;(storage ?? defaultStorage())?.setItem(FINISHED_GAMES_STORAGE_KEY, JSON.stringify([entry, ...games].slice(0, MAX_FINISHED_GAMES)))
  } catch {
    // The history is an extra; a full storage must not disturb the end of the game.
  }
}

export function clearFinishedGames(storage?: HistoryStorage): void {
  try {
    ;(storage ?? defaultStorage())?.removeItem(FINISHED_GAMES_STORAGE_KEY)
  } catch {
    // Nothing is stored where storage is unavailable.
  }
}

/** Wins by name, most first; computers count too, because they sit at the table under a name. */
export function countWins(games: readonly FinishedGame[]): { name: string; wins: number }[] {
  const wins = new Map<string, number>()
  for (const { players } of games) wins.set(players[0].name, (wins.get(players[0].name) ?? 0) + 1)
  return [...wins].map(([name, count]) => ({ name, wins: count })).sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name))
}
