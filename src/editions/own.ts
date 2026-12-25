import { SPACES } from '../board/spaces'
import type { BoardSpace } from '../board/types'
import type { Edition, EditionRegistry } from './types'

/** Same limit as the name of a player: longer names would be too small to read on the board of a phone. */
export const OWN_NAME_LENGTH = 20
const PREFIX = 'own:'

/** The spaces a player can name, in board order: streets, railroads and utilities. */
export const NAMED_SPACES: readonly number[] = SPACES.flatMap((space, index) => space.type === 'property' || space.type === 'railroad' || space.type === 'utility' ? [index] : [])

/** A board with names chosen by the player. The money, the cards and everything not renamed come from `base`. */
export type OwnBoard = {
  base: string
  name: string
  /** One entry per named space, in the order of NAMED_SPACES; an empty one keeps the name of the base. */
  names: readonly string[]
}

/** Without signs that nobody sees: they would make two equal names different or turn a line around. */
const clean = (name: string) => name.replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()

/** The names as the board will show them, by board index. */
function shownNames(board: OwnBoard, base: Edition): string[] {
  const shown = base.spaces.map(({ space }) => space.name)
  NAMED_SPACES.forEach((index, place) => { shown[index] = clean(board.names[place]) || shown[index] })
  return shown
}

/** The named spaces (places in `names`) that share their name with another space of the board. */
export function findRepeatedNames(board: OwnBoard, base: Edition): number[] {
  const shown = shownNames(board, base).map((name) => name.toLocaleLowerCase())
  return NAMED_SPACES.flatMap((index, place) => shown.some((name, other) => other !== index && name === shown[index]) ? [place] : [])
}

/**
 * The board as an edition id. The id carries the names, so a saved game, a game file and the list of
 * finished games need nothing else to show the same board on any device.
 */
export function toOwnEditionId(board: OwnBoard, base: Edition): string {
  const names = NAMED_SPACES.map((index, place) => {
    const name = clean(board.names[place] ?? '')
    return name === base.spaces[index].space.name ? '' : name
  })
  return `${PREFIX}${board.base}:${JSON.stringify([clean(board.name), ...names])}`
}

/** Reads an id made by `toOwnEditionId`; null for anything else, also for a damaged one. */
export function readOwnBoard(editionId: string, bases: EditionRegistry): OwnBoard | null {
  if (!editionId.startsWith(PREFIX)) return null
  const separator = editionId.indexOf(':', PREFIX.length)
  const base = editionId.slice(PREFIX.length, separator)
  if (separator < 0 || !Object.hasOwn(bases, base)) return null
  let texts: unknown
  try { texts = JSON.parse(editionId.slice(separator + 1)) } catch { return null }
  if (!Array.isArray(texts) || texts.length !== NAMED_SPACES.length + 1 ||
    !texts.every((text): text is string => typeof text === 'string' && text.length <= OWN_NAME_LENGTH)) return null
  const [name, ...names] = texts
  const board = { base, name, names }
  return name !== '' && toOwnEditionId(board, bases[base]) === editionId && findRepeatedNames(board, bases[base]).length === 0 ? board : null
}

/** The base edition with the names of the player, also in the texts of its cards. */
export function createOwnEdition(editionId: string, board: OwnBoard, base: Edition): Edition {
  const shown = shownNames(board, base)
  const spaces = base.spaces.map((entry, index) => shown[index] === entry.space.name
    ? entry
    : { id: entry.id, space: { ...entry.space, name: shown[index] } as BoardSpace })
  const rename = (deck: 'chance' | 'communityChest') => base.decks[deck].map((card) => {
    const { effect } = card
    const target = effect.type === 'moveTo' ? base.spaces.findIndex(({ id }) => id === effect.spaceId) : -1
    return target < 0 ? card : { ...card, text: card.text.replace(base.spaces[target].space.name, () => shown[target]), template: card.text.replace(base.spaces[target].space.name, '{space}') }
  })
  return { ...base, id: editionId, base: base.id, name: board.name, spaces, decks: { chance: rename('chance'), communityChest: rename('communityChest') } }
}
