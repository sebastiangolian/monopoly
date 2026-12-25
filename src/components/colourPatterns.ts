const STORAGE_KEY = 'monopoly-colour-patterns'

export function readColourPatterns(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

/** The styles add a pattern to every colour of streets while the page carries the mark. */
export function applyColourPatterns(enabled: boolean): void {
  document.documentElement.toggleAttribute?.('data-colour-patterns', enabled)
}

export function persistColourPatterns(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // The preference still works for this session when storage is unavailable.
  }
}
