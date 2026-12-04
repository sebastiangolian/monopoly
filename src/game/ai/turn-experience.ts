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
