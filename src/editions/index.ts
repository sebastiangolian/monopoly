import type { Edition, EditionRegistry } from './types'
import { europeEdition } from './europe'
import { polandEdition } from './poland'
import { usaEdition } from './usa'

export { europeEdition, polandEdition, usaEdition }
export const EDITIONS: EditionRegistry = {
  usa: usaEdition,
  europe: europeEdition,
  poland: polandEdition,
}
export const DEFAULT_EDITION_ID = 'usa'
export const DEFAULT_EDITION: Edition = EDITIONS[DEFAULT_EDITION_ID]

export function getEdition(editionId: string): Edition {
  const edition = EDITIONS[editionId]
  if (!edition) throw new RangeError(`Unknown board edition: ${editionId}`)
  return edition
}
