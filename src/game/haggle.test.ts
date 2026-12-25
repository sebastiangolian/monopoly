import { describe, expect, it } from 'vitest'
import { getEdition } from '../editions'
import { advanceComputerState } from './ai/driver'
import { limitOfOffer } from './ai/trade-proposal'
import { cashToAgree } from './ai/trade-strategy'
import { askMore, canHaggle } from './haggle'
import { readGameSave, saveGame } from './persistence'
import { createGame, rejectTrade } from './rules'
import type { ComputerDifficulty, GameState } from './state'

const orange = getEdition('usa').colourGroups.orange.map((id) => getEdition('usa').spaces.findIndex((entry) => entry.id === id))

/** Leo, a computer, has two orange streets and asks Ann for her last one. */
function offered(difficulty: ComputerDifficulty = 'normal', cash = 2000): GameState {
  const base = createGame(['Ann', 'Leo'])
  const state: GameState = {
    ...base,
    current: 1,
    phase: 'endTurn',
    owners: { [orange[0]]: 1, [orange[1]]: 1, [orange[2]]: 0 },
    players: base.players.map((player) => player.id === 1 ? { ...player, cash, controller: 'computer', difficulty } : player),
    computerTradeTracking: { turnPlayerId: 1, proposalsThisTurn: 0, rejectedOffers: [] },
  }
  const next = advanceComputerState(state, () => 0.9)
  expect(next.trade).toMatchObject({ proposerId: 1, recipientId: 0, request: { properties: [orange[2]] } })
  return next
}

describe('asking a computer for more', () => {
  it('makes the trade with the new sum when the computer still gains', () => {
    const game = offered()
    const sum = game.trade!.offer.cash
    expect(canHaggle(game)).toBe(true)
    const agreed = askMore(game, 20)
    expect(agreed).toMatchObject({ phase: 'endTurn', trade: null, owners: { [orange[2]]: 1 } })
    expect(agreed.players.map(({ cash }) => cash)).toEqual([1500 + sum + 20, 2000 - sum - 20])
    expect(agreed.events!.at(-1)).toMatchObject({ type: 'trade', action: 'accepted', offer: { cash: sum + 20 } })
  })

  it('gets the last word when it asks for too much, between the offer and the limit', () => {
    const game = offered()
    const sum = game.trade!.offer.cash
    const limit = limitOfOffer(game, game.trade!)
    expect(limit).toBeGreaterThan(sum + 20)
    const answered = askMore(game, limit - sum + 1)
    expect(answered.phase).toBe('trade')
    expect(answered.trade!.answer).toBe('lastWord')
    expect(answered.trade!.offer.cash).toBeGreaterThanOrEqual(sum)
    expect(answered.trade!.offer.cash).toBeLessThan(limit)
    // Only once.
    expect(canHaggle(answered)).toBe(false)
    expect(askMore(answered, 20)).toBe(answered)
    expect(rejectTrade(answered, 0)).toMatchObject({ phase: 'endTurn', trade: null, owners: { [orange[2]]: 0 } })
    const storage = { value: null as string | null, getItem() { return this.value }, setItem(_: string, value: string) { this.value = value }, removeItem() { this.value = null } }
    expect(saveGame(answered, storage)).toBe(true)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { trade: answered.trade } })
  })

  it.each(['easy', 'normal', 'hard'] as const)('never pays an %s computer less for the street than it has just given', (difficulty) => {
    const game = offered(difficulty, 5000)
    const limit = limitOfOffer(game, game.trade!)
    const sold: GameState = { ...askMore(game, limit - game.trade!.offer.cash), current: 0, phase: 'roll' }
    expect(sold.owners[orange[2]]).toBe(1)
    const rich = { ...sold, players: sold.players.map((player) => player.id === 0 ? { ...player, cash: 20_000 } : player) }
    const none = { cash: 0, properties: [], jailFreeCards: [] }
    const price = cashToAgree(rich, 0, 1, none, { ...none, properties: [orange[2]] })
    expect(price!.offer).toBeGreaterThanOrEqual(limit)
  })

  it('never asks for more than the computer has, nor of a person', () => {
    const game = offered()
    expect(askMore(game, 5000)).toBe(game)
    expect(askMore(game, 0)).toBe(game)
    const person = { ...game, players: game.players.map((player) => ({ ...player, controller: 'human' as const, difficulty: null })) }
    expect(canHaggle(person)).toBe(false)
    expect(canHaggle(createGame(['Ann', 'Leo']))).toBe(false)
  })
})
