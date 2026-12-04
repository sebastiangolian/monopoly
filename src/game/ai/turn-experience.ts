import { advanceComputerState, getComputerActorId } from './driver'
import type { RandomSource } from './index'
import type { GameState, Player } from '../state'

/** Playback rate for the presentation layer; it never changes game rules or AI decisions. */
export type ComputerTurnSpeed = 'slow' | 'normal' | 'fast' | 'instant'

/** Delay between domain actions, in milliseconds. Instant still yields through the scheduler. */
export const COMPUTER_TURN_DELAYS: Readonly<Record<ComputerTurnSpeed, number>> = {
  slow: 1000,
  normal: 350,
  fast: 100,
  instant: 0,
}

export type ComputerTurnActor = {
  id: number
  player: Player
}

/**
 * Resolve the participant responsible for the current phase.
 *
 * The driver owns phase-specific actor selection (including debt, auctions and
 * trade responses). This adapter adds the presentation-layer computer check
 * without duplicating that phase logic.
 */
export function getComputerTurnActor(state: GameState): ComputerTurnActor | null {
  if (state.phase === 'gameOver') return null

  const id = getComputerActorId(state)
  if (id === undefined) return null

  const player = state.players.find((candidate) => candidate.id === id)
  if (!player || player.bankrupt || player.controller !== 'computer') return null

  return { id, player }
}

/**
 * Resolve exactly one computer decision by delegating to the existing AI driver.
 * The caller owns scheduling, pause/resume and committing the returned snapshot.
 */
export function advanceComputerTurn(
  state: GameState,
  random: RandomSource = Math.random,
): GameState {
  if (!getComputerTurnActor(state)) return state
  return advanceComputerState(state, random)
}

/** Result of fast-forwarding computer-controlled decisions until a human can act. */
export type SkipToHumanResult = {
  state: GameState
  actions: number
  reachedHumanTurn: boolean
}

/**
 * Apply the existing AI driver repeatedly in turn order, stopping as soon as
 * the active phase belongs to a human (or the game ends). The guard protects
 * the UI from malformed states or a strategy/rule transition that cannot
 * advance; unchanged snapshots always stop immediately.
 */
export function skipComputerTurnsToHuman(
  initialState: GameState,
  random: RandomSource = Math.random,
  maxActions = 1000,
  onAction?: (state: GameState) => void,
): SkipToHumanResult {
  let state = initialState
  let actions = 0

  while (actions < maxActions) {
    if (!getComputerTurnActor(state)) {
      return { state, actions, reachedHumanTurn: state.phase !== 'gameOver' }
    }

    const next = advanceComputerTurn(state, random)
    if (next === state) {
      return { state, actions, reachedHumanTurn: false }
    }

    state = next
    actions += 1
    onAction?.(state)
  }

  return { state, actions, reachedHumanTurn: !getComputerTurnActor(state) && state.phase !== 'gameOver' }
}

/**
 * Per-App guard for React effect replay, duplicate timer callbacks and competing
 * fast-forward operations. A new immutable snapshot represents a new decision.
 */
export function createComputerTurnActionGuard() {
  const processed = new WeakSet<GameState>()
  let inProgress = false

  return {
    hasProcessed(state: GameState): boolean {
      return processed.has(state)
    },
    isInProgress(): boolean {
      return inProgress
    },
    tryStart(state: GameState): boolean {
      if (inProgress || processed.has(state)) return false
      processed.add(state)
      inProgress = true
      return true
    },
    finish(): void {
      inProgress = false
    },
  }
}
