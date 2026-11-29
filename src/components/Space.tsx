import type { CSSProperties } from 'react'
import type { BoardSpace } from '../board/types'

export type BoardSide = 'bottom' | 'left' | 'top' | 'right' | 'corner'

type SpaceProps = {
  space: BoardSpace
  side: BoardSide
  style: CSSProperties
}

const CORNER_ICONS = { go: '➡️', jail: '🔒', freeParking: '🅿️', goToJail: '👮' } as const

function details(space: BoardSpace): { icon?: string; note?: string } {
  switch (space.type) {
    case 'corner':
      return { icon: CORNER_ICONS[space.kind] }
    case 'property':
      return { note: `$${space.price}` }
    case 'railroad':
      return { icon: '🚂', note: `$${space.price}` }
    case 'utility':
      return { icon: space.icon, note: `$${space.price}` }
    case 'tax':
      return { icon: '💰', note: `Pay $${space.amount}` }
    case 'card':
      return { icon: space.deck === 'chance' ? '❓' : '📦' }
  }
}

export default function Space({ space, side, style }: SpaceProps) {
  const { icon, note } = details(space)
  const group = space.type === 'property' ? space.group : undefined
  const classes = ['space', `space--${space.type}`, `space--${side}`]
  if (group) classes.push(`space--group-${group}`)

  return (
    <div className={classes.join(' ')} style={style} role="listitem">
      {group && <span className="space__band" aria-hidden="true" />}
      <span className="space__name">{space.name}</span>
      {icon && (
        <span className="space__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      {note && <span className="space__note">{note}</span>}
    </div>
  )
}
