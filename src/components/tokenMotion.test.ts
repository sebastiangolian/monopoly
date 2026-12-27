import { describe, expect, it } from 'vitest'
import { getHopKeyframes } from './tokenMotion'

describe('getHopKeyframes', () => {
  it('starts at the previous place, rises half way and ends in place', () => {
    expect(getHopKeyframes({ x: 30, y: -10 }, 10)).toEqual([
      { transform: 'translate(30px, -10px)' },
      { transform: 'translate(15px, -15px) scale(1.18)', offset: 0.5 },
      { transform: 'none' },
    ])
  })

  it('goes by way of the table, clear of the names on the side it passes', () => {
    expect(getHopKeyframes({ x: 0, y: 30 }, 10, { x: 1, y: 0 })[1].transform).toBe('translate(10px, 15px) scale(1.18)')
  })
})
