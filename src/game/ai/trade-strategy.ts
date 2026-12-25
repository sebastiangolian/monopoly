import { expectedLastRound } from '../playTime'
import { getEdition } from '../../editions'
import { transferInterest, validateTrade } from '../rules'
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

/**
 * How much of its rents a street still earns: all without a limit, nothing once nobody else moves
 * any more and only the net worth counts. In the current round only the players after this one move.
 */
export function timeToEarn(state: GameState): number {
  const lastRound = expectedLastRound(state)
  if (!lastRound) return 1
  const seats = state.players.length
  const place = (seat: number) => (seat - (state.firstPlayer ?? 0) + seats) % seats
  const playing = state.players.flatMap((player, seat) => player.bankrupt ? [] : [seat])
  const toMove = playing.filter((seat) => place(seat) > place(state.current)).length
  const rounds = Math.max(0, lastRound - (state.round ?? 1)) + toMove / Math.max(1, playing.length - 1)
  return Math.min(1, rounds / ROUNDS_TO_EARN)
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

type Owners = Readonly<Record<number, number>>

/** What everything a player owns earns together: a station or a whole colour is worth more beside its others. */
function holdingsRentValue(state: GameState, playerId: number, owners: Owners): number {
  const edition = getEdition(state.editionId)
  const custom = edition.pricing.mode === 'custom' ? edition.pricing : null
  const owned = edition.spaces.flatMap((entry, index) => owners[index] === playerId ? [{ entry, index }] : [])
  const inOrder = (type: 'railroad' | 'utility', values: readonly number[]) =>
    owned.filter(({ entry }) => entry.space.type === type).reduce((total, _, place) => total + (values[Math.min(place, values.length - 1)] ?? 0), 0)
  const streets = owned.reduce((total, { entry, index }) => {
    if (entry.space.type !== 'property') return total
    const rents = custom?.propertyRents[entry.id] ?? PROPERTY_RENT[index]
    if (!rents) return total
    const development = state.buildings[index]
    if (development === 'hotel') return total + rents[5]
    if (typeof development === 'number' && development > 0) return total + rents[development]
    const ownsWholeGroup = groupIndexes(state, entry.space.group).every((street) => owners[street] === playerId)
    return total + rents[0] * (ownsWholeGroup ? 2 : 1)
  }, 0)
  return TRADE_VALUE_WEIGHTS.rentHorizon * (
    streets +
    inOrder('railroad', custom?.railroadRents ?? CLASSIC_RAILROAD_RENTS) +
    7 * inOrder('utility', custom?.utilityMultipliers ?? CLASSIC_UTILITY_MULTIPLIERS)
  )
}

/** Owners with these properties moved to a player, or to nobody. */
function moved(owners: Owners, properties: readonly number[], playerId?: number): Owners {
  const after: Record<number, number> = { ...owners }
  for (const index of properties) {
    if (playerId === undefined) delete after[index]
    else after[index] = playerId
  }
  return after
}

/** Value one transferable property for its prospective owner, including mortgage burden. */
export function valueTradeProperty(state: GameState, playerId: number, index: number): number {
  return propertiesValue(state, playerId, [index], moved(state.owners, [index]))
}

/** What these properties add to the others a player owns. */
function propertiesValue(state: GameState, playerId: number, properties: readonly number[], others: Owners): number {
  const spaces = getEdition(state.editionId).spaces
  const known = properties.filter((index) => spaces[index] && 'price' in spaces[index].space)
  return known.reduce((total, index) => total + purchasePrice(state, index) - mortgageBurden(state, index), 0) +
    (holdingsRentValue(state, playerId, moved(others, known, playerId)) - holdingsRentValue(state, playerId, others)) * timeToEarn(state)
}

function cardValue(state: GameState, cards: readonly DeckName[]): number {
  const startingCash = getEdition(state.editionId).economy.startingCash
  const chanceCount = cards.filter((card) => card === 'chance').length
  const chestCount = cards.filter((card) => card === 'communityChest').length
  const distinctDecks = Number(chanceCount > 0) + Number(chestCount > 0)
  const duplicateCards = Math.max(0, chanceCount - 1) + Math.max(0, chestCount - 1)
  return Math.round(startingCash * TRADE_VALUE_WEIGHTS.jailCardFractionOfStartingCash *
    (distinctDecks + duplicateCards * 0.25) * timeToEarn(state))
}

/** What one side of a trade is worth to a player beside the properties that stay with them either way. */
function assetsValue(state: GameState, playerId: number, assets: TradeAssets, others: Owners): number {
  return assets.cash + propertiesValue(state, playerId, assets.properties, others) + cardValue(state, assets.jailFreeCards)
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
  // Both sides count beside what the recipient keeps, so swapping like for like gains nothing.
  const kept = moved(state.owners, request.properties)
  const receivedValue = assetsValue(state, recipientId, offer, kept)
  const givenValue = assetsValue(state, recipientId, request, kept)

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

/** Sums that people say: nobody asks for 137. */
const PRICE_STEP = 10

/**
 * The least cash that turns a refusal into a yes: first less is asked for, then more is given.
 * Null when the computer agrees already, or would not even for all the cash of the proposer. The proposer keeps
 * the interest for mortgaged properties, which is due at once, and never pays only to have the offer accepted.
 * With a counter-offer, `judged` is the game as the computer sees it when it decides, and `ownTerms` the sum it has
 * offered itself for the same goods.
 */
export function cashToAgree(
  state: GameState,
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
  { judged = state, ownTerms = null }: { judged?: GameState; ownTerms?: number | null } = {},
): { offer: number; request: number } | null {
  const refuses = (cash: { offer: number; request: number }) => !(ownTerms !== null && cash.request - cash.offer <= ownTerms) &&
    tradeRefusal(judged, proposerId, recipientId, { ...offer, cash: cash.offer }, { ...request, cash: cash.request }) !== null
  const paid = offer.cash - request.cash
  const nothingToGet = request.properties.length === 0 && request.jailFreeCards.length === 0
  const cash = state.players.find((player) => player.id === proposerId)?.cash ?? 0
  const most = nothingToGet ? 0 : cash - transferInterest(state, request.properties)
  // The same sum on both sides is no part of the deal.
  const split = (sum: number) => ({ offer: Math.max(0, sum), request: Math.max(0, -sum) })
  if (!refuses({ offer: offer.cash, request: request.cash }) || most <= paid || refuses(split(most))) return null
  let refused = paid
  let accepted = most
  while (accepted - refused > 1) {
    const middle = Math.floor((accepted + refused) / 2)
    if (refuses(split(middle))) refused = middle
    else accepted = middle
  }
  // Nobody has to give more than for the sum the computer has offered itself.
  const price = split(Math.min(most, Math.ceil(accepted / PRICE_STEP) * PRICE_STEP, ownTerms === null ? most : -ownTerms))
  return validateTrade(state, proposerId, recipientId, { ...offer, cash: price.offer }, { ...request, cash: price.request }) ? price : null
}
