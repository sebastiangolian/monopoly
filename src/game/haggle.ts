import { limitOfOffer } from './ai/trade-proposal'
import { acceptTrade } from './rules'
import type { GameState, TradeState } from './state'

/** What a person can ask a computer to add, with one tap each. */
export const HAGGLE_STEPS = [20, 50, 100] as const

/** A computer proposed the trade to a person, who has not asked for more yet. */
export function canHaggle(game: GameState): boolean {
  const { trade } = game
  if (game.phase !== 'trade' || !trade || trade.answer) return false
  const controllerOf = (playerId: number) => game.players.find(({ id }) => id === playerId)?.controller
  return controllerOf(trade.proposerId) === 'computer' && controllerOf(trade.recipientId) === 'human'
}

/** The trade with this sum for the person; below zero the person pays. */
const withCash = (trade: TradeState, sum: number): TradeState => ({
  ...trade,
  offer: { ...trade.offer, cash: Math.max(0, sum) },
  request: { ...trade.request, cash: Math.max(0, -sum) },
})

/**
 * Asks the computer for more, once. When it still gains, it agrees and the trade is made. Otherwise it goes half of
 * the way to its limit and that is its last word: whoever asks for too much gets less than by a good guess.
 */
export function askMore(game: GameState, more: number): GameState {
  const { trade } = game
  if (!trade || !canHaggle(game) || !Number.isSafeInteger(more) || more <= 0) return game
  const now = trade.offer.cash - trade.request.cash
  const proposer = game.players.find(({ id }) => id === trade.proposerId)!
  if (now + more > proposer.cash) return game
  const limit = limitOfOffer(game, trade)
  if (now + more <= limit) return acceptTrade({ ...game, trade: withCash(trade, now + more) }, trade.recipientId)
  const half = now + Math.floor((limit - now) / 20) * 10
  return { ...game, trade: { ...withCash(trade, half), answer: 'lastWord' } }
}
