import { describe, expect, it } from 'vitest'
import { SPACES } from '../board/spaces'
import { CARDS } from './cards'
import { acceptTrade, buy, chargePayment, createGame, declareBankruptcy, dropOutOfAuction, pass, placeAuctionBid, proposeTrade, rollAndMove, rollForDoubles, useJailCard } from './rules'

describe('domain event history', () => {
  it('records a complete opening turn in deterministic chronological order', () => {
    const started = createGame(['Ann', 'Bob'])
    expect(started.events).toEqual([
      { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
    ])

    const landed = rollAndMove(started, [1, 2])
    expect(landed.phase).toBe('decision')
    expect(landed.events?.slice(1)).toMatchObject([
      { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' },
      { id: 3, turn: 1, actorId: 0, type: 'playerMoved', from: 0, to: 3, steps: 3, viaCard: false, passedGo: false },
    ])

    const purchased = buy(landed)
    expect(purchased.owners[SPACES.findIndex((space) => space.name === 'Baltic Avenue')]).toBe(0)
    expect(purchased.events?.slice(1).map((event) => event.type)).toEqual([
      'diceRolled',
      'playerMoved',
      'propertyPurchased',
    ])
    expect(purchased.events?.map((event) => event.id)).toEqual([1, 2, 3, 4])
  })

  it('records a rent payment after the roll and movement that caused it', () => {
    const base = createGame(['Ann', 'Bob'])
    const property = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const state = {
      ...base,
      owners: { [property]: 1 },
    }
    const result = rollAndMove(state, [1, 2])
    expect(result.events?.map((event) => event.type)).toEqual([
      'gameStarted',
      'diceRolled',
      'playerMoved',
      'rentPaid',
    ])
    expect(result.events?.at(-1)).toMatchObject({
      id: 4,
      actorId: 0,
      type: 'rentPaid',
      propertyIndex: property,
      debtorId: 0,
      creditorId: 1,
    })
  })
})
