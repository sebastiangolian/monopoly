import type { BoardSpace } from '../board/types'
import type { SpaceIconName } from './SpaceIcon'

const CORNER_ICONS: Record<'go' | 'jail' | 'freeParking' | 'goToJail', SpaceIconName> = { go: 'go', jail: 'jail', freeParking: 'parking', goToJail: 'police' }

/** The picture of a space; streets are recognised by their colour instead. */
export function getSpaceIcon(space: BoardSpace): SpaceIconName | undefined {
  switch (space.type) {
    case 'corner': return CORNER_ICONS[space.kind]
    case 'railroad': return 'train'
    case 'utility': return 'utility'
    case 'tax': return 'tax'
    case 'card': return space.deck === 'chance' ? 'chance' : 'community'
    case 'property': return undefined
  }
}
