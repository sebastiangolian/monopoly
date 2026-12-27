import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'

type Point = { x: number; y: number }

/** Where the table is, seen from each side of the board: a piece hops over the table and not over the names. */
const TOWARDS_TABLE: Readonly<Record<string, Point>> = { bottom: { x: 0, y: -1 }, top: { x: 0, y: 1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }
const UPWARDS: Point = { x: 0, y: -1 }

/** Keyframes of a hop from the previous place (an offset in px) to the current one, by way of a point towards the table. */
export function getHopKeyframes(from: Point, lift: number, towards: Point = UPWARDS): Keyframe[] {
  return [
    { transform: `translate(${from.x}px, ${from.y}px)` },
    { transform: `translate(${from.x / 2 + towards.x * lift}px, ${from.y / 2 + towards.y * lift}px) scale(1.18)`, offset: 0.5 },
    { transform: 'none' },
  ]
}

/**
 * Tokens are drawn inside the space they stand on, so a move replaces the element. This makes the
 * new element start where the old one stood and hop over, instead of jumping from space to space.
 */
export function useTokenMotion(boardRef: RefObject<HTMLElement | null>, positions: Readonly<Record<number, number>>, movingPlayerId: number | null, stepMs: number) {
  const places = useRef(new Map<string, Point & { space: string }>())
  useLayoutEffect(() => {
    const board = boardRef.current
    if (!board) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const box = board.getBoundingClientRect()
    // Undo the zoom: the keyframes are in the board's own pixels.
    const zoom = box.width / board.offsetWidth || 1
    const next = new Map<string, Point & { space: string }>()
    for (const token of board.querySelectorAll<HTMLElement>('.space__tokens .token')) {
      const id = token.dataset.playerNumber ?? ''
      // A hop in progress would shift the measured place.
      token.getAnimations?.().filter((animation) => animation.id === 'token-hop').forEach((animation) => animation.cancel())
      const rect = token.getBoundingClientRect()
      const place = { x: (rect.left - box.left) / zoom, y: (rect.top - box.top) / zoom, space: token.closest<HTMLElement>('.space')?.style.gridArea ?? '' }
      const previous = places.current.get(id)
      next.set(id, place)
      if (still || !previous || !token.animate) continue
      const from = { x: previous.x - place.x, y: previous.y - place.y }
      if (Math.abs(from.x) < 1 && Math.abs(from.y) < 1) continue
      const hops = previous.space !== place.space
      token.animate(getHopKeyframes(from, hops ? 10 : 0, TOWARDS_TABLE[token.closest<HTMLElement>('.space')?.dataset.side ?? '']), { id: 'token-hop', duration: hops && movingPlayerId !== null ? stepMs : 260, easing: 'ease-out' })
    }
    places.current = next
  }, [boardRef, positions, movingPlayerId, stepMs])
}
