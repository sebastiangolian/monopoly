import { getEdition, isEditionId } from '../editions'
import { getHighlights, isHighlight, type Highlight } from './highlights'
import { netWorthSeries } from './netWorthSeries'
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
  /** Everyone's net worth in seat order: at the start, after each round and at the end. Games from before it was kept have none. */
  worth?: number[][]
  /** What stood out; player ids are seats. */
  highlights?: Highlight[]
}

type HistoryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const defaultStorage = () => (typeof window === 'undefined' ? undefined : window.localStorage)

/** The chart needs a line, not a dot; and a game that never seems to end must not fill the storage. */
const [MIN_WORTH_POINTS, MAX_WORTH_POINTS] = [3, 250]

/** What there is to look back on, as far as the game was followed from its start. */
function storyOf(game: GameState): Pick<FinishedGame, 'worth' | 'highlights'> {
  const worth = netWorthSeries(game)
  const highlights = getHighlights(game)
  return {
    ...(worth && worth.length >= MIN_WORTH_POINTS && worth.length <= MAX_WORTH_POINTS ? { worth } : {}),
    ...(highlights.length > 0 ? { highlights } : {}),
  }
}

export function summarizeFinishedGame(game: GameState, finishedAt: number): FinishedGame {
  const seat = (id: number) => game.players.findIndex((player) => player.id === id)
  return {
    key: [game.editionId, game.randomState, game.events?.length ?? 0, game.winnerId, ...game.players.map(({ name }) => name)].join('|'),
    finishedAt,
    editionId: game.editionId,
    rounds: game.round ?? 1,
    ...storyOf(game),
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
    isEditionId(editionId) &&
    Array.isArray(players) && players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS &&
    players.every((player: unknown) => {
      if (typeof player !== 'object' || player === null) return false
      const { name, seat, piece, computer, netWorth, bankrupt } = player as Record<string, unknown>
      return typeof name === 'string' && isCount(seat) && seat < MAX_PLAYERS && (piece === undefined || isPiece(piece)) && typeof computer === 'boolean' && isCount(netWorth) && typeof bankrupt === 'boolean'
    })
}

/** Leaves out the chart or the highlights when they cannot be shown; the game itself stays in the list. */
function withReadableStory({ worth, highlights, ...game }: FinishedGame): FinishedGame {
  const seats = game.players.length
  const spaces = getEdition(game.editionId).spaces.length
  const showsWorth = Array.isArray(worth) && worth.length >= MIN_WORTH_POINTS && worth.length <= MAX_WORTH_POINTS &&
    worth.every((point: unknown) => Array.isArray(point) && point.length === seats && point.every(isCount))
  // The seats name the lines and the players of the highlights.
  const seated = new Set(game.players.map(({ seat }) => seat)).size === seats && game.players.every(({ seat }) => seat < seats)
  return {
    ...game,
    ...(seated && showsWorth ? { worth } : {}),
    ...(seated && Array.isArray(highlights) && highlights.length > 0 && highlights.every((entry) => isHighlight(entry, seats, spaces)) ? { highlights } : {}),
  }
}

/** The finished games of this device, newest first. An entry that cannot be read is left out, the others stay. */
export function readFinishedGames(storage?: HistoryStorage): FinishedGame[] {
  try {
    const stored: unknown = JSON.parse((storage ?? defaultStorage())?.getItem(FINISHED_GAMES_STORAGE_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter(isFinishedGame).slice(0, MAX_FINISHED_GAMES).map(withReadableStory) : []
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
    const list = [entry, ...games].slice(0, MAX_FINISHED_GAMES)
    const write = (value: FinishedGame[]) => (storage ?? defaultStorage())?.setItem(FINISHED_GAMES_STORAGE_KEY, JSON.stringify(value))
    try {
      write(list)
    } catch {
      // Who won matters more than the charts.
      write(list.map(({ worth: _worth, highlights: _highlights, ...bare }) => bare))
    }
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

export type PlayerRecord = { name: string; wins: number; games: number }

/**
 * Wins and games by name, the most wins first and, with as many wins, the fewest games.
 * Computers sit at the table under a name too, but one that never won says nothing.
 */
export function countRecords(games: readonly FinishedGame[]): PlayerRecord[] {
  const records = new Map<string, PlayerRecord & { person: boolean }>()
  for (const { players } of games) {
    players.forEach(({ name, computer }, place) => {
      const { wins, games: played, person } = records.get(name) ?? { wins: 0, games: 0, person: false }
      records.set(name, { name, wins: wins + (place === 0 ? 1 : 0), games: played + 1, person: person || !computer })
    })
  }
  return [...records.values()].filter(({ wins, person }) => person || wins > 0)
    .sort((a, b) => b.wins - a.wins || a.games - b.games || a.name.localeCompare(b.name))
    .map(({ name, wins, games: played }) => ({ name, wins, games: played }))
}
