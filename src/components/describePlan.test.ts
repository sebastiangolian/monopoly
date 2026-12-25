import { describe, expect, it } from 'vitest'
import { getRaisePlan } from '../game/raisePlan'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import { describePlan } from './describePlan'

const owing = (amount: number, over: Partial<GameState>): GameState => {
  const base = createGame(['Ann', 'Bob'])
  return { ...base, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount }, players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player), ...over }
}
const text = (game: GameState, language: 'en' | 'pl' | 'es' = 'en') => describePlan(getRaisePlan(game)!, game, language)

describe('the plan in words', () => {
  it('names mortgages and counts the buildings of a street', () => {
    expect(text(owing(170, { owners: { 5: 0, 13: 0 } }))).toBe('Mortgage: States Avenue, Reading Railroad.')
    expect(text(owing(100, { owners: { 1: 0, 3: 0 }, buildings: { 1: 2, 3: 2 } }))).toMatch(/^Sell buildings: (Mediterranean|Baltic) Avenue ×2, (Mediterranean|Baltic) Avenue ×2\.$/)
  })

  it('says that all buildings of a colour go when the bank has no houses to swap a hotel for', () => {
    const full = owing(200, {
      owners: { 1: 0, 3: 0, 6: 1, 8: 1, 9: 1, 11: 1, 13: 1, 14: 1, 16: 1, 18: 1, 19: 1 },
      buildings: { 1: 'hotel', 3: 4, 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 2, 18: 1, 19: 1 },
    })
    expect(text(full)).toBe('Sell all buildings on Mediterranean Avenue, Baltic Avenue.')
    expect(text(full, 'pl')).toContain('wszystkie budynki')
    expect(text(full, 'es')).toContain('todos los edificios')
  })
})
