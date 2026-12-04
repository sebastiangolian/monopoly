import { describe, expect, it, vi } from 'vitest'
import {
  COMPUTER_TURN_SPEED_STORAGE_KEY,
  COMPUTER_TURN_SPEEDS,
  DEFAULT_COMPUTER_TURN_SPEED,
  getComputerTurnDelayMs,
  persistComputerTurnSpeed,
  readComputerTurnSpeed,
} from './speed'

function storage(initial: string | null = null) {
  let value = initial
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, next: string) => { value = next }),
    value: () => value,
  }
}

describe('computer turn speed preference', () => {
  it('defaults to Normal when no preference has been saved', () => {
    expect(readComputerTurnSpeed(storage())).toBe(DEFAULT_COMPUTER_TURN_SPEED)
    expect(DEFAULT_COMPUTER_TURN_SPEED).toBe('normal')
  })

  it.each(COMPUTER_TURN_SPEEDS)('reads the saved %s preference', (speed) => {
    expect(readComputerTurnSpeed(storage(speed))).toBe(speed)
  })

  it.each([null, '', 'medium', 'FAST', '100', '{}'])('falls back to Normal for invalid stored value %s', (value) => {
    expect(readComputerTurnSpeed(storage(value))).toBe('normal')
  })

  it('persists the selected value under the stable device preference key', () => {
    const target = storage()
    persistComputerTurnSpeed('fast', target)
    expect(target.setItem).toHaveBeenCalledWith(COMPUTER_TURN_SPEED_STORAGE_KEY, 'fast')
    expect(readComputerTurnSpeed(target)).toBe('fast')
  })

  it('does not throw when storage access is unavailable', () => {
    const target = {
      getItem: vi.fn(() => { throw new Error('blocked') }),
      setItem: vi.fn(() => { throw new Error('blocked') }),
    }
    expect(readComputerTurnSpeed(target)).toBe('normal')
    expect(() => persistComputerTurnSpeed('slow', target)).not.toThrow()
  })

  it('maps every speed to a deterministic delay', () => {
    expect(getComputerTurnDelayMs('slow')).toBeGreaterThan(getComputerTurnDelayMs('normal'))
    expect(getComputerTurnDelayMs('normal')).toBeGreaterThan(getComputerTurnDelayMs('fast'))
    expect(getComputerTurnDelayMs('fast')).toBeGreaterThan(getComputerTurnDelayMs('instant'))
    expect(getComputerTurnDelayMs('instant')).toBe(0)
  })
})
