import { isEarlierMoment, readGameSave, saveGame } from './persistence'
import type { GameState } from './state'

export const OTHER_GAMES_STORAGE_KEY = 'monopoly-other-games'
/** Enough for a game with every group of friends, small enough to leave room for the one being played. */
export const MAX_OTHER_GAMES = 5

/** An unfinished game that waits while another one is played. */
export type OtherGame = { id: number; game: GameState }
/** As stored: the same envelope as the save of the current game. `id` is the moment it was left, in ms since 1970. */
type Entry = { id: number; save: unknown }
type OtherGamesStorage = Pick<Storage, 'getItem' | 'setItem'>

const single = (value: string | null = null) => ({
  value,
  getItem() { return this.value },
  setItem(_: string, next: string) { this.value = next },
  removeItem() { this.value = null },
})

function readEntries(storage: OtherGamesStorage): Entry[] {
  try {
    const stored: unknown = JSON.parse(storage.getItem(OTHER_GAMES_STORAGE_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((entry): entry is Entry => typeof entry === 'object' && entry !== null && Number.isSafeInteger(entry.id) && 'save' in entry) : []
  } catch {
    return []
  }
}

function gameOf(entry: Entry): GameState | null {
  const result = readGameSave(single(JSON.stringify(entry.save)))
  return result.status === 'loaded' ? result.game : null
}

/** The same moment of the same game, or an earlier one: nothing is lost without it. */
function isCopy(old: GameState, game: GameState): boolean {
  return isEarlierMoment(old, game) || JSON.stringify(old) === JSON.stringify(game)
}

/** The waiting games, the one left last first. An entry this version cannot read is left out, but stays stored. */
export function readOtherGames(storage?: OtherGamesStorage): OtherGame[] {
  try {
    return readEntries(storage ?? window.localStorage).flatMap((entry) => {
      const game = gameOf(entry)
      return game ? [{ id: entry.id, game }] : []
    })
  } catch {
    return []
  }
}

export type KeepResult = 'kept' | 'too-many' | 'no-room'

/**
 * Puts a game aside. With MAX_OTHER_GAMES waiting already it changes nothing, unless `dropOldest`. `instead` is the
 * waiting game about to be played: it does not count, and it stays in the list until it is saved as the current one.
 * A finished game has nothing to go back to.
 */
export function keepForLater(game: GameState, { now = Date.now(), storage, instead, dropOldest = false }: { now?: number; storage?: OtherGamesStorage; instead?: GameState; dropOldest?: boolean } = {}): KeepResult {
  if (game.phase === 'gameOver') return 'kept'
  try {
    const target = storage ?? window.localStorage
    const copy = single()
    if (!saveGame(game, copy)) return 'no-room'
    const save: unknown = JSON.parse(copy.value!)
    const saved = gameOf({ id: 0, save })!
    // An entry that this version cannot read takes no place and is never dropped.
    const others = readEntries(target).map((entry) => ({ entry, other: gameOf(entry) })).filter(({ other }) => !other || !isCopy(other, saved))
    const counted = others.filter(({ other }) => other && !(instead && isCopy(other, instead)))
    if (counted.length >= MAX_OTHER_GAMES && !dropOldest) return 'too-many'
    const dropped = new Set(counted.slice(MAX_OTHER_GAMES - 1).map(({ entry }) => entry))
    const left = others.map(({ entry }) => entry).filter((entry) => !dropped.has(entry))
    const id = Math.max(now, ...left.map((entry) => entry.id + 1))
    target.setItem(OTHER_GAMES_STORAGE_KEY, JSON.stringify([{ id, save }, ...left]))
    return 'kept'
  } catch {
    return 'no-room'
  }
}

function keepOnly(wanted: (entry: Entry) => boolean, storage?: OtherGamesStorage): void {
  try {
    const target = storage ?? window.localStorage
    const entries = readEntries(target)
    const left = entries.filter(wanted)
    if (left.length < entries.length) target.setItem(OTHER_GAMES_STORAGE_KEY, JSON.stringify(left))
  } catch {
    // Without storage nothing waits.
  }
}

export function removeOtherGame(id: number, storage?: OtherGamesStorage): void {
  keepOnly((entry) => entry.id !== id, storage)
}

/** Once a game is played again it does not wait any more. */
export function removeCopiesOf(game: GameState, storage?: OtherGamesStorage): void {
  keepOnly((entry) => {
    const other = gameOf(entry)
    return !other || !isCopy(other, game)
  }, storage)
}
