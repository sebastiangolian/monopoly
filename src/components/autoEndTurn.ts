const STORAGE_KEY = 'monopoly-auto-end-turn'

/** Time to read what happened, and to touch the screen to keep the turn. */
export const AUTO_END_TURN_DELAY_MS = 2_000

export function readAutoEndTurn(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function persistAutoEndTurn(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // The preference still works for this session when storage is unavailable.
  }
}
