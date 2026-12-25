import { DEFAULT_EDITION_ID, EDITIONS } from '../editions'
import { findRepeatedNames, NAMED_SPACES, OWN_NAME_LENGTH, readOwnBoard, toOwnEditionId, type OwnBoard } from '../editions/own'

export const OWN_BOARD_STORAGE_KEY = 'monopoly-own-board'

type OwnBoardStorage = Pick<Storage, 'getItem' | 'setItem'>

export function emptyOwnBoard(base: string = DEFAULT_EDITION_ID): OwnBoard {
  return { base: Object.hasOwn(EDITIONS, base) ? base : DEFAULT_EDITION_ID, name: '', names: NAMED_SPACES.map(() => '') }
}

/** What the player typed last, also when it is not finished; null when there is nothing usable. */
export function readOwnBoardDraft(storage?: OwnBoardStorage): OwnBoard | null {
  try {
    const value = JSON.parse((storage ?? window.localStorage).getItem(OWN_BOARD_STORAGE_KEY) ?? 'null') as Partial<OwnBoard> | null
    const short = (text: unknown) => typeof text === 'string' && text.length <= OWN_NAME_LENGTH
    if (!value || typeof value.base !== 'string' || !Object.hasOwn(EDITIONS, value.base) || !short(value.name)) return null
    if (!Array.isArray(value.names) || value.names.length !== NAMED_SPACES.length || !value.names.every(short)) return null
    return { base: value.base, name: value.name!, names: value.names }
  } catch {
    return null
  }
}

/** The edition of a board that is ready to play, or null while it has no names or two spaces share one. */
export function ownEditionIdOf(board: OwnBoard | null, defaultName: string): string | null {
  if (!board || board.names.every((name) => name.trim() === '')) return null
  const base = EDITIONS[board.base]
  return findRepeatedNames(board, base).length > 0 ? null : toOwnEditionId({ ...board, name: board.name.trim() || defaultName }, base)
}

/** A board from somebody else takes the place of the typed one, also when the storage is too full for it: no old one may come back. */
export function replaceOwnBoardDraft(board: OwnBoard, storage?: OwnBoardStorage & Pick<Storage, 'removeItem'>): void {
  try { (storage ?? window.localStorage).removeItem(OWN_BOARD_STORAGE_KEY) } catch { /* Without a storage there is no old one. */ }
  persistOwnBoardDraft(board, storage)
}

/** The board that would be lost with it: what the player typed, also when it is not finished, or the one that is chosen. */
export function boardAtStake(chosenEditionId: string, storage?: OwnBoardStorage): OwnBoard | null {
  const draft = readOwnBoardDraft(storage)
  return draft && [draft.name, ...draft.names].some((name) => name.trim() !== '') ? draft : readOwnBoard(chosenEditionId, EDITIONS)
}

export function persistOwnBoardDraft(board: OwnBoard, storage?: OwnBoardStorage): void {
  try {
    (storage ?? window.localStorage).setItem(OWN_BOARD_STORAGE_KEY, JSON.stringify(board))
  } catch {
    // The board can still be played; its names are in the game itself.
  }
}
