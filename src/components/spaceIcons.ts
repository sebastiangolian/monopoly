import type { BoardSpace } from '../board/types'
import type { SpaceArtName } from './SpaceArt'

const CORNERS: Record<Extract<BoardSpace, { type: 'corner' }>['kind'], SpaceArtName> = { go: 'go', jail: 'jail', freeParking: 'car', goToJail: 'siren' }

/** The drawing of a space; streets are recognised by their colour instead. */
export function getSpaceArt(space: BoardSpace, index: number): SpaceArtName | undefined {
  switch (space.type) {
    case 'corner': return CORNERS[space.kind]
    case 'railroad': return 'train'
    // On the same places in every edition: power before water, income before luxury.
    case 'utility': return index < 20 ? 'bulb' : 'tap'
    case 'tax': return index < 20 ? 'coins' : 'gem'
    case 'card': return space.deck === 'chance' ? 'question' : 'chest'
    case 'property': return undefined
  }
}
