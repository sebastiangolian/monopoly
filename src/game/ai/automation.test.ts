import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '../rules'
import type { GameState } from '../state'
import { advanceComputerState, getComputerActorId } from './driver'
import { createComputerActionRunner, scheduleComputerAction } from './automation'
import { GAME_SAVE_KEY, readGameSave, saveGame } from '../persistence'

function computerGame(): GameState {
  const initial = createGame(['Computer', 'Human'])
  return {
    ...initial,
    players: initial.players.map((player, index) => index === 0
      ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const }
      : player),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('computer action lifecycle', () => {
  it('schedules one action and cancels it when the effect is cleaned up', () => {
    vi.useFakeTimers()
    const action = vi.fn()
    const cleanup = scheduleComputerAction(action, 350)
    vi.advanceTimersByTime(349)
    expect(action).not.toHaveBeenCalled()
    cleanup()
    vi.advanceTimersByTime(1)
    expect(action).not.toHaveBeenCalled()
  })

  it('can pause by cancelling a pending action and resume by scheduling it again', () => {
    vi.useFakeTimers()
    const action = vi.fn()
    const cancelPausedAction = scheduleComputerAction(action, 100)
    cancelPausedAction()
    vi.advanceTimersByTime(500)
    expect(action).not.toHaveBeenCalled()

    scheduleComputerAction(action, 100)
    vi.advanceTimersByTime(99)
    expect(action).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('executes a snapshot at most once even when the runner is called repeatedly', () => {
    const snapshot = computerGame()
    let current: GameState | null = snapshot
    const advance = vi.fn((state: GameState) => advanceComputerState(state, () => 0.5))
    const persist = vi.fn()
    const commit = vi.fn()
    const run = createComputerActionRunner()

    expect(run(snapshot, () => current, advance, persist, commit)).toBe(true)
    expect(run(snapshot, () => current, advance, persist, commit)).toBe(false)
    expect(advance).toHaveBeenCalledTimes(1)
    expect(persist).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenCalledTimes(1)
    expect(current).toBe(snapshot)
  })

  it('ignores a stale snapshot after a newer game state has been committed', () => {
    const snapshot = computerGame()
    const newer = { ...snapshot, current: 1 }
    const advance = vi.fn((state: GameState) => state)
    const persist = vi.fn()
    const commit = vi.fn()
    const run = createComputerActionRunner()

    expect(run(snapshot, () => newer, advance, persist, commit)).toBe(false)
    expect(advance).not.toHaveBeenCalled()
    expect(persist).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalled()
  })

  it('persists before publishing a completed action to React', () => {
    const snapshot = computerGame()
    let current: GameState | null = snapshot
    const calls: string[] = []
    const next = advanceComputerState(snapshot, () => 0.5)
    const run = createComputerActionRunner()

    expect(run(
      snapshot,
      () => current,
      () => next,
      () => { calls.push('persist') },
      (state) => { calls.push('commit'); current = state },
    )).toBe(true)
    expect(calls).toEqual(['persist', 'commit'])
    expect(current).toBe(next)
  })

  it('restores the latest saved computer state after a page reload', () => {
    const storage = {
      value: null as string | null,
      getItem(_key: string) { return this.value },
      setItem(_key: string, value: string) { this.value = value },
      removeItem() { this.value = null },
    }
    const initial = computerGame()
    const next = advanceComputerState(initial, () => 0.5)
    expect(saveGame(next, storage)).toBe(true)
    const reloaded = readGameSave(storage)
    expect(reloaded).toEqual({ status: 'loaded', game: next })
    if (reloaded.status === 'loaded') {
      const actorId = getComputerActorId(reloaded.game)
      expect(reloaded.game.players.find((player) => player.id === actorId)?.controller).toBe('computer')
    }
    expect(JSON.parse(storage.value!).game).toEqual(next)
    expect(storage.getItem(GAME_SAVE_KEY)).toBe(storage.value)
  })
})
