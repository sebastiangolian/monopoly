import { isEditionId } from '../editions'

const MARK = '#board='
const OWN = 'own:'

/**
 * A link that carries a player's own board. Everything is after the "#", which browsers never send to a server.
 * Base64 without "+", "/" and "=": message apps cut a link at quotes and brackets.
 */
export function boardLink(editionId: string, page: string): string {
  const bytes = new TextEncoder().encode(editionId.slice(OWN.length))
  const text = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
  return page + MARK + text.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** The board in the address: its edition id, 'damaged' for a link that lost a part, null when there is none. */
export function readBoardLink(hash: string): string | 'damaged' | null {
  if (!hash.startsWith(MARK)) return null
  try {
    const bytes = Uint8Array.from(atob(hash.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
    const editionId = OWN + new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return isEditionId(editionId) ? editionId : 'damaged'
  } catch {
    return 'damaged'
  }
}
