import { describe, expect, it } from 'vitest'
import { getEdition } from '../editions'
import { createGame, rollAndMove, sellBuilding } from '../game/rules'
import type { GameState } from '../game/state'
import { getCardTotal } from './cardTotal'

const cards = getEdition('usa').decks.chance
const draw = (type: string, change: Partial<GameState> = {}, cash = 1500) => {
  const card = cards.findIndex(({ effect }) => effect.type === type)
  const base = createGame(['Ann', 'Bob', 'Cid'])
  const state: GameState = {
    ...base, ...change,
    players: base.players.map((player) => player.id === 0 ? { ...player, cash } : player),
    decks: { ...base.decks, chance: { draw: [card, ...base.decks.chance.draw.filter((id) => id !== card)], discard: [] } },
  }
  return rollAndMove(state, [3, 4])
}

describe('the sum of a card', () => {
  it('counts the houses and hotels of a repair', () => {
    const owners = { 6: 0, 8: 0, 9: 0, 1: 0, 3: 0 }
    expect(getCardTotal(draw('repair', { owners, buildings: { 6: 1, 8: 2, 9: 1, 1: 'hotel', 3: 'hotel' } }))).toBe(4 * 25 + 2 * 100)
    expect(getCardTotal(draw('repair', { owners }))).toBe(0)
  })

  it('stays the same while houses are sold to pay for it', () => {
    const owing = draw('repair', { owners: { 6: 0, 8: 0, 9: 0 }, buildings: { 6: 1, 8: 1, 9: 1 } }, 5)
    expect(owing.phase).toBe('debt')
    expect(getCardTotal(owing)).toBe(75)
    expect(getCardTotal(sellBuilding(owing, 6))).toBe(75)
  })

  it('adds up what goes to every other player', () => {
    expect(getCardTotal(draw('payEach'))).toBe(100)
    const twoLeft = draw('payEach')
    expect(getCardTotal({ ...twoLeft, players: twoLeft.players.map((player) => player.id === 2 ? { ...player, bankrupt: true } : player) })).toBe(50)
  })

  it('stays the same when somebody goes bankrupt over it', () => {
    const drawn = draw('payEach')
    const players = drawn.players.map((player) => player.id === 2 ? { ...player, bankrupt: true } : player)
    const event = { ...drawn.events!.at(-1)!, type: 'bankruptcy', debtorId: 2, creditorId: 0, cashTransferred: 0, propertyIndices: [], jailFreeCardsReturned: [] } as NonNullable<GameState['events']>[number]
    expect(getCardTotal({ ...drawn, players, events: [...drawn.events!, event] })).toBe(100)
  })

  it('says nothing about a card that names its sum, and before any card', () => {
    expect(getCardTotal(draw('collect'))).toBeNull()
    expect(getCardTotal(draw('goToJail'))).toBeNull()
    expect(getCardTotal(createGame(['Ann', 'Bob']))).toBeNull()
  })
})
