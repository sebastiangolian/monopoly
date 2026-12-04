import { describe, expect, it, vi } from 'vitest'
import { COMPUTER_TURN_SPEED_STORAGE_KEY, getComputerTurnDelay, getInitialComputerTurnSpeed, persistComputerTurnSpeed, readComputerTurnSpeed, shouldWaitForBoardMovement } from './turn-preferences'

function storage(initial: string | null = null) {
  const values = new Map<string, string>()
  if (initial !== null) values.set(COMPUTER_TURN_SPEED_STORAGE_KEY, initial)
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
  }
}

describe('computer turn speed preference', () => {
  it.each([['slow', true], ['normal', true], ['fast', true], ['instant', false]] as const)('movement synchronization for %s speed is %s', (speed, expected) => {
    expect(shouldWaitForBoardMovement(speed)).toBe(expected)
  })
  it.each([['slow', 1200], ['normal', 600], ['fast', 150], ['instant', 0]] as const)('maps %s to %i ms', (speed, delay) => {
    expect(getComputerTurnDelay(speed)).toBe(delay)
  })
  it.each(['slow', 'normal', 'fast', 'instant'] as const)('persists %s independently in device storage', (speed) => {
    const target = storage()
    persistComputerTurnSpeed(speed, target)
    expect(target.setItem).toHaveBeenCalledWith(COMPUTER_TURN_SPEED_STORAGE_KEY, speed)
    expect(readComputerTurnSpeed(target)).toBe(speed)
  })
  it('defaults to normal for missing or invalid values', () => {
    expect(getInitialComputerTurnSpeed(storage())).toBe('normal')
    expect(getInitialComputerTurnSpeed(storage('turbo'))).toBe('normal')
  })
  it('falls back safely when storage is unavailable', () => {
    const target = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readComputerTurnSpeed(target)).toBe('normal')
    expect(() => persistComputerTurnSpeed('fast', target)).not.toThrow()
  })
})
