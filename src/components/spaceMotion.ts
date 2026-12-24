import { useEffect, useRef, type RefObject } from 'react'
import type { PropertyDevelopment } from '../game/state'
import { PHONE_QUERY } from './usePhoneLayout'

const level = (development: PropertyDevelopment | undefined) => development === 'hotel' ? 5 : development ?? 0

/** What just happened to a space, compared with the last time it was drawn. */
export function getSpaceChange(before: { owner?: number; development?: PropertyDevelopment }, after: { owner?: number; development?: PropertyDevelopment }): 'bought' | 'built' | null {
  if (level(after.development) > level(before.development)) return 'built'
  if (after.owner !== undefined && after.owner !== before.owner) return 'bought'
  return null
}

/**
 * Phones: a bought space is stamped with its owner's tag and a new house or hotel drops onto the
 * colour band. The board as it is when it first appears does not move.
 */
export function useSpaceMotion(space: RefObject<HTMLElement | null>, owner: number | undefined, development: PropertyDevelopment | undefined) {
  const last = useRef({ owner, development })
  useEffect(() => {
    const change = getSpaceChange(last.current, { owner, development })
    last.current = { owner, development }
    if (!change || !window.matchMedia?.(PHONE_QUERY).matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const target = space.current?.querySelector(change === 'built' ? '.space__buildings > :last-child' : '.space__ownership')
    target?.animate?.(change === 'built'
      ? [{ transform: 'translateY(-1.6rem) scale(1.8)', opacity: 0 }, { transform: 'translateY(0) scale(1.25)', opacity: 1, offset: 0.6 }, { transform: 'none' }]
      : [{ transform: 'scale(3) rotate(-14deg)', opacity: 0 }, { transform: 'scale(0.88)', opacity: 1, offset: 0.65 }, { transform: 'none' }],
    { id: `space-${change}`, duration: 460, easing: 'ease-out' })
    // A colour, not a filter: a filter would push the pieces on the space behind its neighbours.
    space.current?.animate?.([{ backgroundColor: '#ffd84d', offset: 0 }], { id: 'space-glow', duration: 900, easing: 'ease-out' })
  }, [space, owner, development])
}
