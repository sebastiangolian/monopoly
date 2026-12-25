import { advanceComputerState } from './ai/driver'
import { finishEarly } from './rules'
import type { GameState } from './state'

/** Mortgages, sells and pays for whoever owes money, as a hard computer would; somebody who cannot pay is bankrupt. */
function settleDebts(game: GameState): GameState {
  let state = game
  // An offer made to raise money for a debt is off the table.
  if (state.trade?.resumePhase === 'debt') state = { ...state, phase: 'debt', trade: null }
  while (state.debt) {
    const { debtorId } = state.debt
    const debtor = state.players.find(({ id }) => id === debtorId)!
    const next = advanceComputerState({ ...state, players: state.players.map((player) => player === debtor ? { ...player, controller: 'computer', difficulty: 'hard' } : player) })
    state = { ...next, players: next.players.map((player) => player.id === debtorId ? { ...player, controller: debtor.controller, difficulty: debtor.difficulty } : player) }
  }
  return state
}

/** Ends the game at once: debts are settled, and the highest net worth wins. */
export function finishNow(game: GameState): GameState {
  return game.phase === 'gameOver' ? game : finishEarly(settleDebts(game))
}
