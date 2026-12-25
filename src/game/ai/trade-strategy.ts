import { getEdition } from '../../editions'
import { CLASSIC_RAILROAD_RENTS, CLASSIC_UTILITY_MULTIPLIERS, PROPERTY_RENT } from '../rents'
import type { DeckName, GameState, TradeAssets } from '../state'
import { getDifficultyPreset } from './difficulty'

/** A transparent breakdown of one participant's strategic value for a trade. */
export type TradeEvaluation = {
  receivedValue: number
  givenValue: number
  ownMonopolyGain: number
  opponentMonopolyGain: number
  /** Positive scores favour acceptance; negative scores favour rejection. */
  score: number
}

/** Stable deterministic weights; scores are strategic values, not currency promises. */
export const TRADE_VALUE_WEIGHTS = {
  rentHorizon: 4,
  monopolyPremium: 0.65,
  jailCardFractionOfStartingCash: 0.2,
} as const

/** With fewer rounds left than this, rents and whole colours are worth less and less. */
const ROUNDS_TO_EARN = 5

/** How much of its rents a street still earns: all without a limit, nothing in the last round, when only the net worth counts. */
export function timeToEarn(state: GameState): number {
  if (!state.roundLimit) return 1
  return Math.min(1, Math.max(0, state.roundLimit - (state.round ?? 1)) / ROUNDS_TO_EARN)
}

function roundMortgage(value: number, rounding: 'floor' | 'ceil' | 'round'): number {
  if (rounding === 'floor') return Math.floor(value)
  if (rounding === 'ceil') return Math.ceil(value)
  return Math.round(value)
}

function purchasePrice(state: GameState, index: number): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || !('price' in entry.space)) return 0
  return edition.pricing.mode === 'custom'
    ? edition.pricing.prices?.[entry.id] ?? entry.space.price
    : entry.space.price
}

/** What a mortgage costs the new owner: the interest on the transfer and paying it off. */
function mortgageBurden(state: GameState, index: number): number {
  if (!state.mortgaged.includes(index)) return 0
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || !('price' in entry.space)) return 0
  const mortgageValue = edition.pricing.mode === 'custom'
    ? edition.pricing.mortgageValues?.[entry.id] ??
      roundMortgage(entry.space.price * edition.mortgage.valueRatio, edition.mortgage.rounding)
    : roundMortgage(entry.space.price * edition.mortgage.valueRatio, edition.mortgage.rounding)
  return mortgageValue + roundMortgage(mortgageValue * edition.mortgage.interestRate, edition.mortgage.rounding)
}

function groupIndexes(state: GameState, group: string): number[] {
  const edition = getEdition(state.editionId)
  const ids = edition.colourGroups[group as keyof typeof edition.colourGroups] ?? []
  return ids
    .map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    .filter((index) => index >= 0)
}

function propertyRentValue(state: GameState, playerId: number, index: number): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || !('price' in entry.space)) return 0

  if (entry.space.type === 'property') {
    const rents = edition.pricing.mode === 'custom'
      ? edition.pricing.propertyRents[entry.id] ?? PROPERTY_RENT[index]
      : PROPERTY_RENT[index]
    if (!rents) return 0
    const development = state.buildings[index]
    if (development === 'hotel') return rents[5] * TRADE_VALUE_WEIGHTS.rentHorizon
    if (typeof development === 'number' && development > 0) {
      return rents[development] * TRADE_VALUE_WEIGHTS.rentHorizon
    }
    const group = groupIndexes(state, entry.space.group)
    const ownsWholeGroup = group.length > 0 && group.every((groupIndex) =>
      state.owners[groupIndex] === playerId || groupIndex === index,
    )
    return rents[0] * TRADE_VALUE_WEIGHTS.rentHorizon * (ownsWholeGroup ? 2 : 1)
  }

  if (entry.space.type === 'railroad') {
    const rents = edition.pricing.mode === 'custom'
      ? edition.pricing.railroadRents
      : CLASSIC_RAILROAD_RENTS
    const owned = edition.spaces.filter((candidate, candidateIndex) =>
      candidate.space.type === 'railroad' &&
      (state.owners[candidateIndex] === playerId || candidateIndex === index),
    ).length
    return (rents[Math.max(0, Math.min(owned - 1, rents.length - 1))] ?? 0) *
      TRADE_VALUE_WEIGHTS.rentHorizon
  }

  if (entry.space.type === 'utility') {
    const multipliers = edition.pricing.mode === 'custom'
      ? edition.pricing.utilityMultipliers
      : CLASSIC_UTILITY_MULTIPLIERS
    const owned = edition.spaces.filter((candidate, candidateIndex) =>
      candidate.space.type === 'utility' &&
      (state.owners[candidateIndex] === playerId || candidateIndex === index),
    ).length
    return 7 * (multipliers[Math.max(0, Math.min(owned - 1, multipliers.length - 1))] ?? 0) *
      TRADE_VALUE_WEIGHTS.rentHorizon
  }

  return 0
}

/** Value one transferable property for its prospective owner, including mortgage burden. */
export function valueTradeProperty(state: GameState, playerId: number, index: number): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || !('price' in entry.space)) return 0
  return purchasePrice(state, index) +
    propertyRentValue(state, playerId, index) * timeToEarn(state) -
    mortgageBurden(state, index)
}

function cardValue(state: GameState, cards: readonly DeckName[]): number {
  const startingCash = getEdition(state.editionId).economy.startingCash
  const chanceCount = cards.filter((card) => card === 'chance').length
  const chestCount = cards.filter((card) => card === 'communityChest').length
  const distinctDecks = Number(chanceCount > 0) + Number(chestCount > 0)
  const duplicateCards = Math.max(0, chanceCount - 1) + Math.max(0, chestCount - 1)
  return Math.round(startingCash * TRADE_VALUE_WEIGHTS.jailCardFractionOfStartingCash *
    (distinctDecks + duplicateCards * 0.25))
}

function assetsValue(state: GameState, playerId: number, assets: TradeAssets): number {
  return assets.cash +
    assets.properties.reduce((total, index) => total + valueTradeProperty(state, playerId, index), 0) +
    cardValue(state, assets.jailFreeCards)
}

function ownershipAfterTrade(
  state: GameState,
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
): Record<number, number> {
  const owners = { ...state.owners }
  for (const index of offer.properties) owners[index] = recipientId
  for (const index of request.properties) owners[index] = proposerId
  return owners
}

function monopolyValue(
  state: GameState,
  playerId: number,
  owners: Readonly<Record<number, number>>,
): number {
  const edition = getEdition(state.editionId)
  return Object.values(edition.colourGroups).reduce((total, ids) => {
    const indexes = ids
      .map((id) => edition.spaces.findIndex((entry) => entry.id === id))
      .filter((index) => index >= 0)
    if (indexes.length === 0 || !indexes.every((index) => owners[index] === playerId)) return total
    const groupPrice = indexes.reduce((sum, index) => sum + purchasePrice(state, index), 0)
    return total + Math.round(groupPrice * TRADE_VALUE_WEIGHTS.monopolyPremium)
  }, 0)
}

function monopolyDelta(
  state: GameState,
  playerId: number,
  ownersAfter: Readonly<Record<number, number>>,
): number {
  return Math.round((monopolyValue(state, playerId, ownersAfter) - monopolyValue(state, playerId, state.owners)) * timeToEarn(state))
}

/**
 * Evaluate a proposed trade from the recipient's perspective.
 * offer is what the proposer gives the recipient; request is what the recipient
 * gives the proposer. Monopoly completion is scored for both sides, so an
 * otherwise balanced trade can be rejected when it creates a valuable set for
 * the opponent. The result uses only the supplied snapshot and edition data.
 */
export function evaluateTradeForRecipient(
  state: GameState,
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
): TradeEvaluation {
  const proposer = state.players.find((player) => player.id === proposerId)
  const recipient = state.players.find((player) => player.id === recipientId)
  if (!proposer || !recipient || proposerId === recipientId) {
    return {
      receivedValue: 0,
      givenValue: 0,
      ownMonopolyGain: 0,
      opponentMonopolyGain: 0,
      score: Number.NEGATIVE_INFINITY,
    }
  }

  const ownersAfter = ownershipAfterTrade(state, proposerId, recipientId, offer, request)
  const ownMonopolyGain = monopolyDelta(state, recipientId, ownersAfter)
  const opponentMonopolyGain = monopolyDelta(state, proposerId, ownersAfter)
  const receivedValue = assetsValue(state, recipientId, offer)
  const givenValue = assetsValue(state, recipientId, request)

  return {
    receivedValue,
    givenValue,
    ownMonopolyGain,
    opponentMonopolyGain,
    score: receivedValue - givenValue + ownMonopolyGain -
      opponentMonopolyGain * getDifficultyPreset(state, recipientId).tradeMonopolyPenalty,
  }
}

/** What a street that brings a colour closer is worth on top, once the whole colour is sold. */
export const PROGRESS_PREMIUM = 0.15

/** What the recipient would lose with streets of colours it is collecting: the premium it pays for them itself. */
function progressLost(state: GameState, recipientId: number, request: TradeAssets): number {
  const spaces = getEdition(state.editionId).spaces
  return request.properties.reduce((total, index) => {
    const space = spaces[index]?.space
    if (space?.type !== 'property') return total
    const group = groupIndexes(state, space.group)
    const collecting = group.every((street) => state.owners[street] !== undefined) &&
      group.some((street) => state.owners[street] === recipientId && !request.properties.includes(street)) &&
      group.some((street) => state.owners[street] !== recipientId)
    return collecting ? total + valueTradeProperty(state, recipientId, index) * PROGRESS_PREMIUM * timeToEarn(state) : total
  }, 0)
}

/** What a computer answers to an offer: null when it accepts, otherwise the reason it gives. */
export function tradeRefusal(
  state: GameState,
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
): 'unfavourable' | 'monopolyRisk' | null {
  const preset = getDifficultyPreset(state, recipientId)
  const evaluation = evaluateTradeForRecipient(state, proposerId, recipientId, offer, request)
  // Breaking up its own colour costs a computer what it would pay to complete one, so nobody can
  // sell it a street and buy it back for less.
  const score = evaluation.score + Math.min(0, evaluation.ownMonopolyGain) * (preset.tradeMonopolyAppetite - 1) -
    progressLost(state, recipientId, request)
  const createsOpponentMonopoly = evaluation.opponentMonopolyGain > Math.max(0, evaluation.ownMonopolyGain)
  if (createsOpponentMonopoly &&
    score < Math.max(50, evaluation.opponentMonopolyGain * 0.35 * preset.tradeMonopolyPenalty)) return 'monopolyRisk'
  const acceptanceThreshold = Math.max(25, Math.round(evaluation.givenValue * 0.08 * preset.tradeAcceptanceThreshold))
  return score >= acceptanceThreshold ? null : 'unfavourable'
}
