import type { GameState } from '../state'
import type { RandomSource } from './index'
import { advanceComputerState, getComputerActorId } from './driver'

/** Resolve consecutive computer decisions synchronously, stopping at a human actor or game over. */
export function skipComputerActionsUntilHuman(
  initial: GameState,
  random: RandomSource = Math.random,
): GameState {
  let state = initial
  let transitions = 0

  while (state.phase !== 'gameOver' && transitions < 1000) {
    const actorId = getComputerActorId(state)
    if (actorId === undefined) break
    const actor = state.players.find((player) => player.id === actorId)
    if (!actor || actor.bankrupt || actor.controller !== 'computer') break

    const next = advanceComputerState(state, random)
    if (next === state) break
    state = next
    transitions += 1
  }

  return state
}
