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

/** True while only computer players can still bid: people have nothing left to decide or watch for. */
export function isComputerOnlyAuction(state: GameState): boolean {
  if (state.phase !== 'auction' || !state.auction) return false
  return state.auction.participants
    .filter((participant) => participant.status === 'active')
    .every((participant) => state.players.find((player) => player.id === participant.playerId)?.controller === 'computer')
}

/** Resolve the remaining bids of a computer-only auction at once, stopping when this property is settled. */
export function finishComputerOnlyAuction(initial: GameState, random: RandomSource = Math.random): GameState {
  const propertyIndex = initial.auction?.propertyIndex
  let state = initial
  for (let transitions = 0; transitions < 1000; transitions++) {
    if (!isComputerOnlyAuction(state) || state.auction?.propertyIndex !== propertyIndex) break
    const next = advanceComputerState(state, random)
    if (next === state) break
    state = next
  }
  return state
}
