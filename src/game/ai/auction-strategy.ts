import { getEdition } from '../../editions'
import type { GameState } from '../state'
import { valueProperty } from './property-valuation'
import { getDifficultyPreset } from './difficulty'

export type AuctionBidDecision = {
  /** Strategic ceiling before considering the player's available cash. */
  valuationLimit: number
  /** Highest legal offer after preserving the cash reserve. */
  maximumBid: number
  /** The next offer, or null when the bot should permanently leave this auction. */
  bid: number | null
  reserve: number
  reason: 'bid' | 'insufficient-cash' | 'over-value' | 'not-current-bidder' | 'invalid-auction'
}

/** Preserve a portion of starting cash for rent, taxes and other turn expenses. */
export function computerCashReserve(state: GameState, playerId?: number): number {
  const base = getEdition(state.editionId).economy.startingCash * 0.15
  return Math.ceil(base * (playerId === undefined ? 1 : getDifficultyPreset(state, playerId).cashReserveMultiplier))
}

/** The least a computer offers, and raises by. */
export function getMinimumBid(state: GameState): number {
  return Math.max(1, Math.ceil(getEdition(state.editionId).economy.startingCash * 0.01 / 10) * 10)
}

/**
 * Decide whether to make the next auction offer.
 *
 * The bot bids the smallest amount that beats the current offer, never exceeds
 * its deterministic strategic valuation, and never spends its protected cash
 * reserve. Returning null means it should drop out rather than bid again.
 */
export function chooseAuctionBid(state: GameState, playerId: number): AuctionBidDecision {
  const auction = state.auction
  const player = state.players.find((candidate) => candidate.id === playerId)
  const reserve = computerCashReserve(state, playerId)
  const empty = (reason: AuctionBidDecision['reason'], valuationLimit = 0, maximumBid = 0): AuctionBidDecision => ({
    valuationLimit,
    maximumBid,
    bid: null,
    reserve,
    reason,
  })

  if (
    state.phase !== 'auction' ||
    !auction ||
    !player ||
    player.bankrupt ||
    player.controller !== 'computer'
  ) return empty('invalid-auction')

  const participant = auction.participants.find((entry) => entry.playerId === playerId)
  if (
    auction.currentBidderId !== playerId ||
    participant?.status !== 'active'
  ) return empty('not-current-bidder')

  const preset = getDifficultyPreset(state, playerId)
  const valuationLimit = Math.floor(valueProperty(state, playerId, auction.propertyIndex).total * preset.auctionValuationMultiplier)
  const maximumBid = Math.max(0, Math.min(
    valuationLimit,
    Math.floor(player.cash - reserve),
  ))
  const minimumIncrement = getMinimumBid(state)
  const nextBid = Math.max(minimumIncrement, auction.currentBid + minimumIncrement)

  if (maximumBid < nextBid) {
    return empty(
      player.cash - reserve < nextBid ? 'insufficient-cash' : 'over-value',
      valuationLimit,
      maximumBid,
    )
  }

  return {
    valuationLimit,
    maximumBid,
    bid: nextBid,
    reserve,
    reason: 'bid',
  }
}
