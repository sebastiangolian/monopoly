import type { CSSProperties } from 'react'
import type { BoardSpace } from '../board/types'
import type { GameState, Player, PropertyDevelopment } from '../game/state'

export type BoardSide = 'bottom' | 'left' | 'top' | 'right' | 'corner'

type SpaceProps = {
  space: BoardSpace
  index: number
  side: BoardSide
  style: CSSProperties
  game: GameState
  tokens?: readonly Player[]
  activePlayerId?: number
}

const CORNER_ICONS = { go: '➡️', jail: '🔒', freeParking: '🅿️', goToJail: '👮' } as const

function details(space: BoardSpace): { icon?: string; note?: string } {
  switch (space.type) {
    case 'corner': return { icon: CORNER_ICONS[space.kind] }
    case 'property': return { note: `$${space.price}` }
    case 'railroad': return { icon: '🚂', note: `$${space.price}` }
    case 'utility': return { icon: space.icon, note: `$${space.price}` }
    case 'tax': return { icon: '💰', note: `Pay $${space.amount}` }
    case 'card': return { icon: space.deck === 'chance' ? '❓' : '📦' }
  }
}

function buildingLabel(development: PropertyDevelopment): string {
  return development === 'hotel' ? 'Hotel' : `${development} ${development === 1 ? 'house' : 'houses'}`
}

export default function Space({ space, index, side, style, game, tokens = [], activePlayerId }: SpaceProps) {
  const { icon, note } = details(space)
  const group = space.type === 'property' ? space.group : undefined
  const ownerId = game.owners[index]
  const owner = game.players.find((player) => player.id === ownerId)
  const development = game.buildings[index]
  const mortgaged = game.mortgaged.includes(index)
  const purchasable = space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
  const classes = ['space', `space--${space.type}`, `space--${side}`]
  if (group) classes.push(`space--group-${group}`)
  if (owner) classes.push('space--owned')
  if (mortgaged) classes.push('space--mortgaged')

  return (
    <div
      className={classes.join(' ')}
      style={{ ...style, ...(owner ? { '--owner-color': owner.color } as CSSProperties : {}) }}
      role="listitem"
      aria-label={`${space.name}${owner ? `, owned by ${owner.name}` : ''}${development ? `, ${buildingLabel(development)}` : ''}${mortgaged ? ', mortgaged' : ''}`}
    >
      {group && <span className="space__band" aria-hidden="true" />}
      {purchasable && owner && (
        <span className="space__ownership" title={`Owned by ${owner.name}`} aria-label={`Owner: ${owner.name}`} />
      )}
      {development && (
        <span className={development === 'hotel' ? 'space__buildings space__buildings--hotel' : 'space__buildings'} aria-label={buildingLabel(development)} title={buildingLabel(development)}>
          {development === 'hotel' ? '★' : '■'.repeat(development)}
        </span>
      )}
      {mortgaged && <span className="space__mortgage" title="Mortgaged" aria-label="Mortgaged">M</span>}
      <span className="space__name">{space.name}</span>
      {icon && <span className="space__icon" aria-hidden="true">{icon}</span>}
      {note && <span className="space__note">{note}</span>}
      {tokens.length > 0 && (
        <span className="space__tokens">
          {tokens.map((p) => (
            <span
              key={p.id}
              className={p.id === activePlayerId ? 'token is-active' : 'token'}
              style={{ background: p.color }}
              title={p.inJail ? `${p.name} (in Jail)` : p.name}
              aria-label={`${p.name}'s token${p.inJail ? ', in Jail' : ''}`}
            />
          ))}
        </span>
      )}
    </div>
  )
}
