import { describe, expect, it } from 'vitest'
import { getGroupSale, getPropertyMoves } from '../components/propertyMoves'
import { advanceComputerState } from './ai/driver'
import { validateGameState } from './persistence'
import { availableHouseSupply, canRaiseMissing, createGame, payDebt, sellBuilding, sellColour } from './rules'
import type { GameState } from './state'
import { takeBack } from './undo'

const FULL = { 11: 4, 13: 4, 14: 4, 16: 4, 18: 4, 19: 4, 21: 4, 23: 4 } as const
/** Ann owes Bob $900 with hotels on the dark blues, and Bob has taken every house of the bank. */
function stuck(over: Partial<GameState> = {}): GameState {
  const game = createGame(['Ann', 'Bob'])
  return {
    ...game, phase: 'debt', debt: { debtorId: 0, creditorId: 1, amount: 900 }, debtResumePhase: 'endTurn',
    owners: { 37: 0, 39: 0, ...Object.fromEntries([11, 13, 14, 16, 18, 19, 21, 23, 24].map((index) => [index, 1])) },
    buildings: { 37: 'hotel', 39: 'hotel', ...FULL },
    players: game.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    ...over,
  }
}

describe('selling every building of a colour', () => {
  it('pays a debt that no single sale could, when the bank has no houses', () => {
    const game = stuck()
    expect(availableHouseSupply(game)).toBe(0)
    expect(sellBuilding(game, 37)).toBe(game)
    const sold = sellColour(game, 39)
    // Ten building steps of $200 each, at half the price.
    expect(sold.players[0].cash).toBe(1000)
    expect(sold.buildings).toEqual(FULL)
    expect(payDebt(sold)).toMatchObject({ phase: 'endTurn', players: [{ cash: 100, bankrupt: false }, { cash: 2400 }] })
  })

  it('keeps a valid save, and can be taken back', () => {
    const game = { ...stuck(), buildings: { 37: 4, 39: 'hotel' } } as GameState
    const sold = sellColour(game, 37)
    expect(sold.players[0].cash).toBe(900)
    expect(validateGameState(sold)).toBe(true)
    expect(takeBack({ before: game, after: sold })).toMatchObject({ buildings: game.buildings, players: game.players })
  })

  it('saves a computer from bankruptcy', () => {
    const base = stuck()
    let game: GameState = { ...base, players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer', difficulty: 'normal' } : player) }
    for (let step = 0; step < 5 && game.phase === 'debt'; step++) game = advanceComputerState(game)
    expect(game.players[0]).toMatchObject({ bankrupt: false, cash: 100 })
  })

  it('counts for a purchase as well', () => {
    const game = stuck({ phase: 'decision', debt: null })
    const decision = { ...game, players: game.players.map((player) => ({ ...player, position: 5 })) }
    expect(canRaiseMissing(decision)).toBe(true)
  })

  it('is not for the buildings of others, nor for a player who needs no money', () => {
    const game = stuck()
    expect(sellColour(game, 11)).toBe(game)
    expect(sellColour(game, 5)).toBe(game)
    expect(sellColour({ ...game, phase: 'auction' }, 37)).toMatchObject({ buildings: game.buildings })
    expect(getGroupSale({ ...game, phase: 'roll', debt: null }, 37, 'en')).toBeNull()
  })

  it('has a button only where it does more than a single sale', () => {
    expect(getGroupSale(stuck(), 37, 'en')?.label).toBe('Sell all buildings — $1,000')
    expect(getPropertyMoves(stuck(), 37, 'en').map(({ key }) => key)).toEqual(['sell-group'])
    expect(getGroupSale(stuck({ buildings: { 39: 1 } }), 37, 'en')).toBeNull()
    expect(getGroupSale(stuck({ buildings: { 37: 1, 39: 1 } }), 37, 'pl')?.label).toBe('Sprzedaj wszystkie budynki — $200')
  })
})
