import { advanceComputerState } from './ai/driver'
import { placeAuctionBid } from './rules'
import type { GameState } from './state'

/** The game raises by this much, the smallest of the one-tap raises. */
const STEP = 10

/**
 * The person that the game can bid for: the only one left in an auction with computers. With other people at the table
 * a limit on the screen would give it away.
 */
export function getLoneBidder(game: GameState): number | null {
  const active = game.auction?.participants.filter(({ status }) => status === 'active').map(({ playerId }) => game.players.find(({ id }) => id === playerId)) ?? []
  const people = active.filter((player) => player?.controller === 'human')
  return game.phase === 'auction' && people.length === 1 && active.length > 1 ? people[0]!.id : null
}

/**
 * Bids for a person up to a limit, bid by bid as with single taps, until the auction is over or somebody offers more.
 * Computers do not wait in between: nobody has anything to decide.
 */
export function bidUpTo(game: GameState, playerId: number, limit: number): GameState {
  if (getLoneBidder(game) !== playerId || game.auction?.currentBidderId !== playerId) return game
  const property = game.auction.propertyIndex
  let state = game
  // After this one the bank may go on with the next space of a bankrupt player.
  while (state.phase === 'auction' && state.auction?.propertyIndex === property) {
    const { currentBid, currentBidderId } = state.auction
    const next = currentBidderId === playerId ? placeAuctionBid(state, playerId, Math.min(limit, currentBid + STEP)) : advanceComputerState(state)
    if (next === state) break
    state = next
  }
  return state
}
