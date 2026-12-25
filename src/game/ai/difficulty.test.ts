import { describe, expect, it } from 'vitest'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { chooseHouseToBuild } from './building-strategy'
import {
  COMPUTER_DIFFICULTY_PRESETS,
  getDifficultyPreset,
  normalizeDifficulty,
  shouldMakeSuboptimalMove,
} from './difficulty'

function computerState(difficulty: 'easy' | 'normal' | 'medium' | 'hard'): GameState {
  const state = createGame(['CPU', 'Human'])
  return {
    ...state,
    players: state.players.map((player) => player.id === 0
      ? { ...player, controller: 'computer' as const, difficulty }
      : player),
  }
}

describe('computer difficulty presets', () => {
  it('defines progressively stronger deterministic strategy parameters', () => {
    expect(COMPUTER_DIFFICULTY_PRESETS.easy.cashReserveMultiplier).toBeGreaterThan(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.normal.cashReserveMultiplier).toBe(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.easy.purchaseReserveMultiplier).toBeGreaterThan(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.normal.purchaseReserveMultiplier).toBe(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.hard.purchaseReserveMultiplier).toBeLessThan(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.hard.cashReserveMultiplier).toBeLessThan(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.easy.suboptimalMoveChance).toBe(0.65)
    expect(COMPUTER_DIFFICULTY_PRESETS.normal.suboptimalMoveChance).toBe(0)
    expect(COMPUTER_DIFFICULTY_PRESETS.hard.suboptimalMoveChance).toBe(0)
  })

  it("uses the selected player's preset and maps legacy medium to normal", () => {
    expect(getDifficultyPreset(computerState('easy'), 0)).toEqual(COMPUTER_DIFFICULTY_PRESETS.easy)
    expect(getDifficultyPreset(computerState('normal'), 0)).toEqual(COMPUTER_DIFFICULTY_PRESETS.normal)
    expect(getDifficultyPreset(computerState('medium'), 0)).toEqual(COMPUTER_DIFFICULTY_PRESETS.normal)
    expect(normalizeDifficulty('medium')).toBe('normal')
    expect(normalizeDifficulty(null)).toBe('normal')
  })

  it('makes Easy mistakes through an injected deterministic random source', () => {
    const easy = COMPUTER_DIFFICULTY_PRESETS.easy
    expect(shouldMakeSuboptimalMove(easy, () => 0.649)).toBe(true)
    expect(shouldMakeSuboptimalMove(easy, () => 0.65)).toBe(false)
    expect(shouldMakeSuboptimalMove(COMPUTER_DIFFICULTY_PRESETS.normal, () => {
      throw new Error('Normal must not consume randomness.')
    })).toBe(false)
  })

  it('rejects invalid random source values when a mistake roll is required', () => {
    expect(() => shouldMakeSuboptimalMove(COMPUTER_DIFFICULTY_PRESETS.easy, () => 1)).toThrow(RangeError)
  })
})

describe('difficulty decision probability', () => {
  it('uses the exact 65 percent Easy threshold over a deterministic sample', () => {
    let seed = 0x12345678
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 0x100000000
    }
    const trials = 10_000
    let mistakes = 0
    for (let index = 0; index < trials; index += 1) {
      if (shouldMakeSuboptimalMove(COMPUTER_DIFFICULTY_PRESETS.easy, random)) mistakes += 1
    }
    expect(mistakes).toBeGreaterThan(6300)
    expect(mistakes).toBeLessThan(6700)
  })

  it.each(['normal', 'hard'] as const)('never requests a mistake roll for %s', (difficulty) => {
    expect(shouldMakeSuboptimalMove(COMPUTER_DIFFICULTY_PRESETS[difficulty], () => {
      throw new Error(`${difficulty} must not use the suboptimal-move random roll.`)
    })).toBe(false)
  })

  it('lets a hard computer build with cash that a normal one keeps', () => {
    const base = createGame(['Computer', 'Bob'])
    const state = (difficulty: 'normal' | 'hard') => ({
      ...base, phase: 'endTurn' as const, owners: { 6: 0, 8: 0, 9: 0, 39: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer' as const, difficulty, cash: 250 } : player),
    })
    expect(chooseHouseToBuild(state('normal'), 0)).toBeNull()
    expect(chooseHouseToBuild(state('hard'), 0)).toMatchObject({ cost: 50 })
  })

  it('provides explicit, ordered values for every strategy dimension', () => {
    const { easy, normal, hard } = COMPUTER_DIFFICULTY_PRESETS
    for (const key of [
      'cashReserveMultiplier',
      'purchaseReserveMultiplier',      'auctionValuationMultiplier',
      'buildingAppetite',
      'tradeAcceptanceThreshold',
      'tradeMonopolyPenalty',
      'tradeProposalFairness',
      'debtBuildingPreservation',
    ] as const) {
      if (key === 'cashReserveMultiplier' || key === 'purchaseReserveMultiplier') {
        expect(easy[key]).toBeGreaterThan(normal[key])
        expect(normal[key]).toBeGreaterThanOrEqual(hard[key])
      } else if (key === 'tradeAcceptanceThreshold') {
        expect(easy[key]).toBeLessThanOrEqual(normal[key])
        expect(normal[key]).toBeLessThan(hard[key])
      } else if (key === 'tradeProposalFairness') {
        expect(easy[key]).toBeLessThanOrEqual(normal[key])
        expect(normal[key]).toBeGreaterThan(hard[key])
      } else {
        expect(easy[key]).toBeLessThanOrEqual(normal[key])
        expect(normal[key]).toBeLessThanOrEqual(hard[key])
      }
    }
    expect(easy.suboptimalMoveChance).toBe(0.65)
    expect(normal.suboptimalMoveChance).toBe(0)
    expect(hard.suboptimalMoveChance).toBe(0)
  })
})
