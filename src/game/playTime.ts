import { recordEvent } from './rules'
import type { GameState } from './state'

/** Minutes of play to choose from; the round in which they are over is played to its end. */
export const TIME_LIMITS = [30, 60, 90, 120] as const
export type TimeLimit = (typeof TIME_LIMITS)[number] | null

/** A single turn never counts for longer: the players have left the game lying open. */
export const LONGEST_TURN_MS = 5 * 60_000

export const isTimeLimit = (value: unknown): value is TimeLimit => value === null || TIME_LIMITS.some((limit) => limit === value)

/** Adds the time that a turn took. The round in which the time runs out becomes the last one. */
export function addPlayedTime(state: GameState, milliseconds: number): GameState {
  if (!state.timeLimit || state.roundLimit || state.phase === 'gameOver') return state
  const playedMs = (state.playedMs ?? 0) + Math.round(Math.min(Math.max(milliseconds, 0), LONGEST_TURN_MS))
  if (playedMs < state.timeLimit * 60_000) return { ...state, playedMs }
  return recordEvent({ ...state, playedMs, roundLimit: state.round ?? 1 }, { type: 'lastRound', reason: 'time' }, null)
}

/** Whole minutes that are left; null without a time limit and once the last round has begun. */
export function minutesLeft(state: GameState): number | null {
  if (!state.timeLimit || state.roundLimit) return null
  return Math.max(1, Math.ceil(state.timeLimit - (state.playedMs ?? 0) / 60_000))
}

/** The last round: the one agreed on, or with a time limit the one to expect at the pace so far. */
export function expectedLastRound(state: GameState): number | null {
  if (state.roundLimit) return state.roundLimit
  const done = (state.round ?? 1) - 1
  if (!state.timeLimit || !state.playedMs || done < 1) return null
  return done + Math.max(1, Math.ceil((state.timeLimit * 60_000 - state.playedMs) / (state.playedMs / done)))
}
