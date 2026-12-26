import { describe, expect, it } from 'vitest'
import { leaveSeat, reseat, swapSeats } from './seating'

const names = ['Ann', 'Bob', 'Cid', 'Dan', 'free', 'free too']

describe('the order of the players', () => {
  it('lets neighbours change places', () => {
    expect(reseat(names, swapSeats(6, 2, 1))).toEqual(['Ann', 'Cid', 'Bob', 'Dan', 'free', 'free too'])
  })

  it('closes the gap when somebody leaves, and keeps that player for the next free seat', () => {
    expect(reseat(names, leaveSeat(6, 4, 1))).toEqual(['Ann', 'Cid', 'Dan', 'Bob', 'free', 'free too'])
    expect(reseat(names, leaveSeat(6, 4, 3))).toEqual(names)
    expect(reseat(names, leaveSeat(6, 6, 0))).toEqual(['Bob', 'Cid', 'Dan', 'free', 'free too', 'Ann'])
  })
})
