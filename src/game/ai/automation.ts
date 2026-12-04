import type { GameState } from '../state'

export type ComputerActionScheduler = Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>

/** Schedule one guarded computer action and return a cleanup function for React effects. */
export function scheduleComputerAction(
  action: () => void,
  delay: number,
  scheduler: ComputerActionScheduler = globalThis,
): () => void {
  const timeout = scheduler.setTimeout(action, delay)
  return () => scheduler.clearTimeout(timeout)
}

/**
 * Creates a per-App action runner. A snapshot can be committed at most once;
 * stale snapshots are ignored, and persistence happens before React is notified.
 */
export function createComputerActionRunner() {
  const processed = new WeakSet<GameState>()

  return (
    snapshot: GameState,
    getCurrent: () => GameState | null,
    advance: (state: GameState) => GameState,
    persist: (state: GameState) => unknown,
    commit: (state: GameState) => void,
  ): boolean => {
    if (getCurrent() !== snapshot || processed.has(snapshot)) return false
    processed.add(snapshot)
    const next = advance(snapshot)
    if (next === snapshot) return false
    persist(next)
    commit(next)
    return true
  }
}

/** Resolve a skipped turn while persisting every intermediate domain action. */
export function resolveAndPersistComputerTurn(
  snapshot: GameState,
  advanceUntilHuman: (state: GameState, onAction: (next: GameState) => void) => GameState,
  persist: (state: GameState) => unknown,
): GameState {
  return advanceUntilHuman(snapshot, persist)
}
