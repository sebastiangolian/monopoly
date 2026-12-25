import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import { completedGroups } from './completedGroups'

// Red: 21, 23, 24. Yellow: 26, 27, 29. Brown: 1, 3.
const game = { ...createGame(['Ann', 'Bob', 'Cid']), owners: { 21: 0, 23: 0, 24: 1, 26: 1, 27: 1, 29: 0, 1: 0, 3: 0 } }
const trade = (offer: number[], request: number[]) => completedGroups(game, { proposerId: 0, recipientId: 1, offer: { properties: offer }, request: { properties: request } })

describe('completedGroups', () => {
  it('names both sides of a swap in board order', () => {
    expect(trade([29], [24])).toEqual([{ playerId: 0, group: 'red' }, { playerId: 1, group: 'yellow' }])
  })

  it('leaves out groups that stay with their owner or are only passed on in part', () => {
    expect(trade([], [])).toEqual([])
    expect(trade([1], [])).toEqual([])
    expect(trade([21], [26])).toEqual([])
  })

  it('counts a whole group that changes hands', () => {
    expect(trade([1, 3], [])).toEqual([{ playerId: 1, group: 'brown' }])
  })

  it('needs every street to have an owner', () => {
    const partly = { ...game, owners: { 21: 0, 24: 1 } }
    expect(completedGroups(partly, { proposerId: 0, recipientId: 1, offer: { properties: [] }, request: { properties: [24] } })).toEqual([])
  })
})
