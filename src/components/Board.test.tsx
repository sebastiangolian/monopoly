import { describe, expect, it } from 'vitest'
import { getMovementPath } from './Board'
import type { GameEvent } from '../game/events'

describe('board token movement path', () => {
  const movement = (from: number, steps: number, to: number): Extract<GameEvent, { type: 'playerMoved' }> => ({
    id: 2,
    turn: 1,
    actorId: 0,
    type: 'playerMoved',
    from,
    to,
    steps,
    viaCard: false,
    passedGo: false,
    salary: 0,
  })

  it('visits each intervening space in clockwise order', () => {
    expect(getMovementPath(movement(4, 3, 7))).toEqual([5, 6, 7])
  })

  it('wraps around GO one space at a time', () => {
    expect(getMovementPath(movement(38, 4, 2))).toEqual([39, 0, 1, 2])
  })

  it('returns no intermediate animation steps when reduced motion is requested', () => {
    expect(getMovementPath(movement(4, 3, 7), true)).toEqual([])
  })

  it('handles card movement across GO', () => {
    expect(getMovementPath({ ...movement(36, 4, 0), viaCard: true, passedGo: true, salary: 200 })).toEqual([37, 38, 39, 0])
  })
})
