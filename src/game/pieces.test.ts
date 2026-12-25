import { describe, expect, it } from 'vitest'
import { choosePiece, piecesOfSeats } from './pieces'

describe('playing pieces', () => {
  it('gives every seat its own piece when nothing is chosen', () => {
    expect(piecesOfSeats()).toEqual([0, 1, 2, 3, 4, 5])
    expect(piecesOfSeats([5])).toEqual([5, 1, 2, 3, 4, 0])
  })

  it('never gives one piece to two seats', () => {
    expect(piecesOfSeats([2, 7])).toEqual([2, 7, 0, 3, 4, 5])
    expect(piecesOfSeats([4, 4])).toEqual([4, 1, 2, 3, 0, 5])
    expect(piecesOfSeats([3, 0, 8, -1])).toEqual([3, 0, 2, 1, 4, 5])
    expect(piecesOfSeats(['1', null, 1.5])).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('swaps the pieces of two seats', () => {
    expect(choosePiece([0, 1, 2, 3], 0, 1)).toEqual([1, 0, 2, 3])
    expect(choosePiece([0, 1, 2, 3], 0, 6)).toEqual([6, 1, 2, 3])
    expect(choosePiece([0, 1, 2, 3], 2, 2)).toEqual([0, 1, 2, 3])
  })
})
