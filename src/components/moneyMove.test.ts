import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import { getCashChanges, getMoneyMove } from './moneyMove'

const event = (payload: object) => ({ id: 1, turn: 1, actorId: 0, ...payload }) as GameEvent

describe('getMoneyMove', () => {
  it.each([
    ['rent', { type: 'rentPaid', propertyIndex: 8, debtorId: 0, creditorId: 1, amount: 400, paid: 400, unpaid: 0 }, { from: 0, to: 1, amount: 400 }],
    ['rent paid in part', { type: 'rentPaid', propertyIndex: 8, debtorId: 0, creditorId: 1, amount: 400, paid: 100, unpaid: 300 }, { from: 0, to: 1, amount: 100 }],
    ['a tax', { type: 'taxPaid', propertyIndex: 4, tax: 'income', amount: 200, paid: 200, unpaid: 0 }, { from: 0, to: null, amount: 200 }],
    ['a card that pays', { type: 'cashCollected', reason: 'card', amount: 50 }, { from: null, to: 0, amount: 50 }],
    ['a purchase', { type: 'propertyPurchased', propertyIndex: 6, price: 100 }, { from: 0, to: null, amount: 100 }],
    ['a mortgage', { type: 'propertyFinancing', action: 'mortgaged', propertyIndex: 6, amount: 50 }, { from: null, to: 0, amount: 50 }],
    ['a won auction', { type: 'auction', action: 'won', propertyIndex: 6, bidderId: 2, amount: 70 }, { from: 2, to: null, amount: 70 }],
  ])('names who pays whom for %s', (_, payload, expected) => {
    expect(getMoneyMove(event(payload))).toEqual(expected)
  })

  it('is empty when no cash changed hands', () => {
    expect(getMoneyMove(event({ type: 'turnEnded', nextPlayerId: 1, phase: 'roll' }))).toBeNull()
    expect(getMoneyMove(event({ type: 'rentPaid', propertyIndex: 8, debtorId: 0, creditorId: 1, amount: 400, paid: 0, unpaid: 400 }))).toBeNull()
  })
})

describe('getCashChanges', () => {
  it('lists only the players whose cash changed', () => {
    const before = new Map([[0, 1500], [1, 1500], [2, 95]])
    expect(getCashChanges(before, [{ id: 0, cash: 1100 }, { id: 1, cash: 1900 }, { id: 2, cash: 95 }])).toEqual(new Map([[0, -400], [1, 400]]))
  })
})
