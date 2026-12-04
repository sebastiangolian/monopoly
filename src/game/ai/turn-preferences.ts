import type { ComputerTurnSpeed } from './turn-experience'

export const COMPUTER_TURN_PREFERENCES_KEY = 'monopoly-computer-turn-preferences'
export type ComputerTurnPreferences = {
  speed: ComputerTurnSpeed
  paused: boolean
}

export const DEFAULT_COMPUTER_TURN_PREFERENCES: ComputerTurnPreferences = {
  speed: 'normal',
  paused: false,
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

const isSpeed = (value: unknown): value is ComputerTurnSpeed =>
  value === 'slow' || value === 'normal' || value === 'fast' || value === 'instant'

/** Accepts current and legacy preference shapes; malformed or inaccessible storage is harmless. */
export function readComputerTurnPreferences(storage?: StorageLike): ComputerTurnPreferences {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const raw = target?.getItem(COMPUTER_TURN_PREFERENCES_KEY)
    if (!raw) return DEFAULT_COMPUTER_TURN_PREFERENCES

    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_COMPUTER_TURN_PREFERENCES
    }

    const value = parsed as Record<string, unknown>
    const legacySpeed = value.speed ?? value.computerTurnSpeed ?? value.turnSpeed
    const legacyPaused = value.paused ?? value.isPaused ?? false
    return {
      speed: isSpeed(legacySpeed) ? legacySpeed : DEFAULT_COMPUTER_TURN_PREFERENCES.speed,
      paused: typeof legacyPaused === 'boolean' ? legacyPaused : DEFAULT_COMPUTER_TURN_PREFERENCES.paused,
    }
  } catch {
    return DEFAULT_COMPUTER_TURN_PREFERENCES
  }
}

export function persistComputerTurnPreferences(
  preferences: ComputerTurnPreferences,
  storage?: StorageLike,
): void {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    target?.setItem(COMPUTER_TURN_PREFERENCES_KEY, JSON.stringify({
      speed: isSpeed(preferences.speed) ? preferences.speed : DEFAULT_COMPUTER_TURN_PREFERENCES.speed,
      paused: typeof preferences.paused === 'boolean' ? preferences.paused : DEFAULT_COMPUTER_TURN_PREFERENCES.paused,
    }))
  } catch {
    // Controls remain usable when browser storage is disabled or full.
  }
}
