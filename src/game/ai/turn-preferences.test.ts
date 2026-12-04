import { describe, expect, it, vi } from 'vitest'
import {
  COMPUTER_TURN_PREFERENCES_KEY,
  DEFAULT_COMPUTER_TURN_PREFERENCES,
  persistComputerTurnPreferences,
  readComputerTurnPreferences,
} from './turn-preferences'

function memoryStorage(initial: string | null = null) {
  let value = initial
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, next: string) => { value = next }),
    value: () => value,
  }
}

describe('computer turn preferences', () => {
  it.each([
    ['slow', 1000],
    ['normal', 350],
    ['fast', 100],
    ['instant', 0],
  ] as const)('round-trips the %s speed', (speed) => {
    const storage = memoryStorage()
    persistComputerTurnPreferences({ speed, paused: true }, storage)
    expect(storage.setItem).toHaveBeenCalledWith(
      COMPUTER_TURN_PREFERENCES_KEY,
      JSON.stringify({ speed, paused: true }),
    )
    expect(readComputerTurnPreferences(storage)).toEqual({ speed, paused: true })
  })

  it('uses safe defaults when no preference has been saved', () => {
    expect(readComputerTurnPreferences(memoryStorage())).toEqual(DEFAULT_COMPUTER_TURN_PREFERENCES)
  })
  it('persists pause and resume transitions independently of playback speed', () => {
    const storage = memoryStorage()
    persistComputerTurnPreferences({ speed: 'fast', paused: true }, storage)
    expect(readComputerTurnPreferences(storage)).toEqual({ speed: 'fast', paused: true })
    persistComputerTurnPreferences({ speed: 'fast', paused: false }, storage)
    expect(readComputerTurnPreferences(storage)).toEqual({ speed: 'fast', paused: false })
  })

  it.each([
    '{',
    'null',
    '[]',
    JSON.stringify({ speed: 'turbo', paused: 'yes' }),
  ])('ignores malformed preference data: %s', (raw) => {
    expect(readComputerTurnPreferences(memoryStorage(raw))).toEqual(DEFAULT_COMPUTER_TURN_PREFERENCES)
  })

  it.each([
    { computerTurnSpeed: 'fast', isPaused: true },
    { turnSpeed: 'slow' },
    { speed: 'instant' },
  ])('migrates a legacy preference shape: %j', (legacy) => {
    const preferences = readComputerTurnPreferences(memoryStorage(JSON.stringify(legacy)))
    const expectedSpeed = 'speed' in legacy ? legacy.speed
      : 'computerTurnSpeed' in legacy ? legacy.computerTurnSpeed
        : 'turnSpeed' in legacy ? legacy.turnSpeed : undefined
    const expectedPaused = 'isPaused' in legacy ? legacy.isPaused : false
    expect(preferences.speed).toBe(expectedSpeed)
    expect(preferences.paused).toBe(expectedPaused)
  })

  it('falls back to defaults when storage access throws', () => {
    const storage = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    }
    expect(readComputerTurnPreferences(storage)).toEqual(DEFAULT_COMPUTER_TURN_PREFERENCES)
    expect(() => persistComputerTurnPreferences({ speed: 'fast', paused: false }, storage)).not.toThrow()
  })

  it('persists validated values without allowing invalid runtime input', () => {
    const storage = memoryStorage()
    persistComputerTurnPreferences({ speed: 'invalid' as never, paused: 1 as never }, storage)
    expect(JSON.parse(storage.value()!)).toEqual(DEFAULT_COMPUTER_TURN_PREFERENCES)
  })
})
