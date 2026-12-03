import { getEdition } from '../../editions'
import { validateTrade } from '../rules'
import { getTradeOfferKey, type GameState, type TradeAssets } from '../state'
import { getInvestmentCashReserve } from './cash-reserve'
import { getDifficultyPreset } from './difficulty'

export const MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN = 2

export type ComputerTradeProposal = {
  recipientId: number
  offer: TradeAssets
  request: TradeAssets
  propertyIndex: number
  cashOffer: number
}

function priceFor(state: GameState, index: number): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || !('price' in entry.space)) return 0
  return edition.pricing.mode === 'custom'
    ? edition.pricing.prices?.[entry.id] ?? entry.space.price
    : entry.space.price
}

function groupIndexes(state: GameState, group: string): number[] {
  const edition = getEdition(state.editionId)
  const ids = edition.colourGroups[group as keyof typeof edition.colourGroups] ?? []
  return ids.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    .filter((index) => index >= 0)
}

/**
 * Find one legal, affordable cash-for-property offer that completes a bot's
 * colour group. Candidates and tie-breaks are ordered by board index.
 */
export function chooseComputerTradeProposal(
  state: GameState,
  proposerId: number,
): ComputerTradeProposal | null {
  const proposer = state.players.find((player) => player.id === proposerId)
  if (
    !proposer || proposer.bankrupt || proposer.controller !== 'computer' ||
    state.players[state.current]?.id !== proposerId ||
    state.phase !== 'decision' || state.trade || state.debt || state.auction
  ) return null

  const tracking = state.computerTradeTracking
  const proposalsThisTurn = tracking?.turnPlayerId === proposerId
    ? tracking.proposalsThisTurn
    : 0
  if (proposalsThisTurn >= MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN) return null
  const rejectedOffers = tracking?.turnPlayerId === proposerId
    ? new Set(tracking.rejectedOffers)
    : new Set<string>()

  const preset = getDifficultyPreset(state, proposerId)
  const reserve = getInvestmentCashReserve(state, proposerId)
  const affordableCash = proposer.cash - reserve
  if (!Number.isSafeInteger(affordableCash) || affordableCash <= 0) return null

  const edition = getEdition(state.editionId)
  const candidates: ComputerTradeProposal[] = []

  for (const groupName of Object.keys(edition.colourGroups)) {
    const indexes = groupIndexes(state, groupName)
    if (indexes.length < 2) continue
    const owned = indexes.filter((index) => state.owners[index] === proposerId)
    if (owned.length !== indexes.length - 1) continue

    const missingIndex = indexes.find((index) => state.owners[index] !== proposerId)
    if (missingIndex === undefined) continue
    const recipientId = state.owners[missingIndex]
    if (recipientId === undefined || recipientId === proposerId) continue
    const recipient = state.players.find((player) => player.id === recipientId)
    if (!recipient || recipient.bankrupt || recipient.controller !== 'human') continue

    // A group containing buildings cannot be traded under the domain rules.
    if (indexes.some((index) => Object.hasOwn(state.buildings, index))) continue

    const price = priceFor(state, missingIndex)
    if (!Number.isSafeInteger(price) || price <= 0) continue
    // Pay a modest premium for completing a monopoly, but never spend the
    // reserve needed for rent, repairs and outstanding obligations.
    const cashOffer = Math.min(affordableCash, Math.ceil(price * (1 + 0.1 * preset.tradeProposalFairness)))
    if (cashOffer <= 0) continue

    const offer: TradeAssets = { cash: cashOffer, properties: [], jailFreeCards: [] }
    const request: TradeAssets = { cash: 0, properties: [missingIndex], jailFreeCards: [] }
    if (!validateTrade(state, proposerId, recipientId, offer, request)) continue
    if (rejectedOffers.has(getTradeOfferKey(proposerId, recipientId, offer, request))) continue

    // The recipient receives cash without surrendering liquidity; the bot's
    // post-trade balance must remain above its calculated safety reserve.
    if (proposer.cash - cashOffer < reserve) continue
    if (!Number.isSafeInteger(recipient.cash + cashOffer)) continue

    candidates.push({ recipientId, offer, request, propertyIndex: missingIndex, cashOffer })
  }

  candidates.sort((a, b) =>
    priceFor(state, b.propertyIndex) - priceFor(state, a.propertyIndex) ||
    a.propertyIndex - b.propertyIndex ||
    a.recipientId - b.recipientId,
  )
  return candidates[0] ?? null
}
