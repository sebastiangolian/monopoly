import {
  buy,
  canPayDebt,
  declareBankruptcy,
  dropOutOfAuction,
  endTurn,
  pass,
  payBail,
  payDebt,
  rollAndMove,
  rollForDoubles,
  useJailCard,
} from '../rules'
import { chooseComputerAction, type RandomSource } from './index'
import type { GameState } from '../state'

/** Resolve the stable player id responsible for the current blocking phase. */
export function getComputerActorId(state: GameState): number | undefined {
  if (state.phase === 'gameOver' || state.phase === 'trade') return undefined
  if (state.phase === 'debt') return state.debt?.debtorId
  if (state.phase === 'auction') return state.auction?.currentBidderId ?? undefined
  return state.players[state.current]?.id
}

/** Apply exactly one baseline action for the computer that currently owns the decision. */
export function advanceComputerState(
  state: GameState,
  random: RandomSource = Math.random,
): GameState {
  const actorId = getComputerActorId(state)
  if (actorId === undefined) return state
  const actor = state.players.find((player) => player.id === actorId)
  if (!actor || actor.bankrupt || actor.controller !== 'computer') return state

  if (state.phase === 'debt') {
    return canPayDebt(state) ? payDebt(state) : declareBankruptcy(state)
  }
  if (state.phase === 'auction') return dropOutOfAuction(state, actorId)

  const action = chooseComputerAction(state, actorId, random)
  switch (action.type) {
    case 'roll': return rollAndMove(state, action.dice)
    case 'rollForDoubles': return rollForDoubles(state, action.dice)
    case 'useJailCard': return useJailCard(state)
    case 'payBail': return payBail(state)
    case 'buy': return buy(state)
    case 'pass': return pass(state)
    case 'endTurn': return endTurn(state)
  }
}
