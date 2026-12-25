import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import type { GameEvent } from '../game/events'
import { completedGroups, groupsCompletedBy } from './completedGroups'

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

describe('groupsCompletedBy', () => {
  const base = { id: 9, turn: 3, actorId: 0 }
  const assets = (properties: number[]) => ({ cash: 0, properties, jailFreeCards: [] })
  const owned = (owners: Record<number, number>) => ({ ...game, owners })
  const events: [string, GameEvent][] = [
    ['a purchase', { ...base, type: 'propertyPurchased', propertyIndex: 24, price: 240 }],
    ['an auction', { ...base, actorId: 2, type: 'auction', action: 'won', propertyIndex: 24, bidderId: 0, amount: 10 }],
    ['a trade', { ...base, actorId: 1, type: 'trade', action: 'accepted', proposerId: 0, recipientId: 1, offer: assets([5]), request: assets([24]) }],
    ['a bankruptcy', { ...base, actorId: 1, type: 'bankruptcy', debtorId: 1, creditorId: 0, cashTransferred: 0, propertyIndices: [5, 24], jailFreeCardsReturned: [] }],
  ]

  it.each(events)('finds the colour that %s made whole', (_, event) => {
    expect(groupsCompletedBy(event, owned({ 5: 1, 21: 0, 23: 0, 24: 0 }))).toEqual([{ playerId: 0, group: 'red' }])
    expect(groupsCompletedBy(event, owned({ 5: 1, 21: 0, 24: 0 }))).toEqual([])
  })

  it('finds nothing in other events', () => {
    expect(groupsCompletedBy({ ...base, type: 'purchaseDeclined', propertyIndex: 24 }, owned({ 21: 0, 23: 0, 24: 0 }))).toEqual([])
    expect(groupsCompletedBy({ ...base, type: 'bankruptcy', debtorId: 1, creditorId: null, cashTransferred: 0, propertyIndices: [24], jailFreeCardsReturned: [] }, owned({}))).toEqual([])
  })
})
