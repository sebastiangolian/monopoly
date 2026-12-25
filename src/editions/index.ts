import type { Edition, EditionRegistry } from './types'
import { europeEdition } from './europe'
import { polandEdition } from './poland'
import { createOwnEdition, readOwnBoard } from './own'
import { spainEdition } from './spain'
import { usaEdition } from './usa'

export { europeEdition, polandEdition, spainEdition, usaEdition }
export const EDITIONS: EditionRegistry = {
  usa: usaEdition,
  europe: europeEdition,
  poland: polandEdition,
  spain: spainEdition,
}
export const DEFAULT_EDITION_ID = 'usa'
export const DEFAULT_EDITION: Edition = EDITIONS[DEFAULT_EDITION_ID]

const ownEditions = new Map<string, Edition>()

function findEdition(editionId: string): Edition | null {
  if (Object.hasOwn(EDITIONS, editionId)) return EDITIONS[editionId]
  const known = ownEditions.get(editionId)
  if (known) return known
  const board = readOwnBoard(editionId, EDITIONS)
  const edition = board && createOwnEdition(editionId, board, EDITIONS[board.base])
  // Only boards are kept: any other text comes from damaged data and is not asked for again.
  if (edition) ownEditions.set(editionId, edition)
  return edition
}

/** Whether this is a printed edition or a well-formed board of the player's own. */
export function isEditionId(value: unknown): value is string {
  return typeof value === 'string' && findEdition(value) !== null
}

export function getEdition(editionId: string): Edition {
  const edition = findEdition(editionId)
  if (!edition) throw new RangeError(`Unknown board edition: ${editionId}`)
  return edition
}
