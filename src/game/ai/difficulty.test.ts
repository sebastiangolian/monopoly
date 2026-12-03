import { describe, expect, it } from 'vitest'
import { createGame } from '../rules'
import type { GameState } from '../state'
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
    expect(COMPUTER_DIFFICULTY_PRESETS.easy.cashReserveMultiplier).toBeLessThan(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.normal.cashReserveMultiplier).toBe(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.hard.cashReserveMultiplier).toBeGreaterThan(1)
    expect(COMPUTER_DIFFICULTY_PRESETS.easy.suboptimalMoveChance).toBe(0.15)
    expect(COMPUTER_DIFFICULTY_PRESETS.normal.suboptimalMoveChance).toBe(0)
    expect(COMPUTER_DIFFICULTY_PRESETS.hard.suboptimalMoveChance).toBe(0)
  })

  it('uses the selected player's preset and maps legacy medium to normal', () => {
    expect(getDifficultyPreset(computerState('easy'), 0)).toEqual(COMPUTER_DIFFICULTY_PRESETS.easy)
    expect(getDifficultyPreset(computerState('normal'), 0)).toEqual(COMPUTER_DIFFICULTY_PRESETS.normal)
    expect(getDifficultyPreset(computerState('medium'), 0)).toEqual(COMPUTER_DIFFICULTY_PRESETS.normal)
    expect(normalizeDifficulty('medium')).toBe('normal')
    expect(normalizeDifficulty(null)).toBe('normal')
  })

  it('makes Easy mistakes through an injected deterministic random source', () => {
    const easy = COMPUTER_DIFFICULTY_PRESETS.easy
    expect(shouldMakeSuboptimalMove(easy, () => 0.149)).toBe(true)
    expect(shouldMakeSuboptimalMove(easy, () => 0.15)).toBe(false)
    expect(shouldMakeSuboptimalMove(COMPUTER_DIFFICULTY_PRESETS.normal, () => {
      throw new Error('Normal must not consume randomness.')
    })).toBe(false)
  })

  it('rejects invalid random source values when a mistake roll is required', () => {
    expect(() => shouldMakeSuboptimalMove(COMPUTER_DIFFICULTY_PRESETS.easy, () => 1)).toThrow(RangeError)
  })
})
