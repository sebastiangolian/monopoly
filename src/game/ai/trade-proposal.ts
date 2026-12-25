import { getEdition } from '../../editions'
import { validateTrade } from '../rules'
import { getTradeOfferKey, type GameState, type TradeAssets, type TradeState } from '../state'
import { getInvestmentCashReserve } from './cash-reserve'
import { getDifficultyPreset } from './difficulty'
import { evaluateTradeForRecipient, PROGRESS_PREMIUM, timeToEarn, tradeRefusal } from './trade-strategy'

export const MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN = 2

export type ComputerTradeProposal = {
  recipientId: number
  offer: TradeAssets
  request: TradeAssets
  propertyIndex: number
  cashOffer: number
}

function groupIndexes(state: GameState, group: string): number[] {
  const edition = getEdition(state.editionId)
  const ids = edition.colourGroups[group as keyof typeof edition.colourGroups] ?? []
  return ids.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    .filter((index) => index >= 0)
}

/** After a refusal the same streets are not asked for again for this many rounds. */
export const TRADE_REFUSAL_ROUNDS = 6

/** True when this player refused to part with these streets a short while ago. */
function refusedLately(state: GameState, proposerId: number, recipientId: number, wanted: readonly number[]): boolean {
  const events = state.events ?? []
  const now = events[events.length - 1]?.turn ?? 0
  const oldest = now - TRADE_REFUSAL_ROUNDS * state.players.filter((player) => !player.bankrupt).length
  let refused = false
  for (let index = events.length - 1; index >= 0 && events[index].turn > oldest; index--) {
    const event = events[index]
    if (event.type !== 'trade' || event.proposerId !== proposerId || event.recipientId !== recipientId) continue
    // An offer stands before its answer in the log.
    if (event.action === 'proposed') {
      if (refused && wanted.some((property) => event.request?.properties.includes(property))) return true
      refused = false
    } else refused = event.action === 'rejected'
  }
  return false
}

const properties = (indexes: readonly number[], cash = 0): TradeAssets => ({ cash, properties: [...indexes], jailFreeCards: [] })

/**
 * Up to where a computer raises the offer it has made: what the streets are worth to it, and never the cash it
 * keeps for rents. It would ask at least as much to sell them back, or a person could earn by doing that again and
 * again. The sum is what the other player gets; below zero, what that player pays.
 */
export function limitOfOffer(state: GameState, { proposerId, recipientId, offer, request }: Pick<TradeState, 'proposerId' | 'recipientId' | 'offer' | 'request'>): number {
  const now = offer.cash - request.cash
  const mine = evaluateTradeForRecipient(state, recipientId, proposerId, { ...request, cash: 0 }, { ...offer, cash: 0 })
  const completes = mine.ownMonopolyGain > 0
  // It gives a whole colour away only on the terms it has chosen itself.
  if (!completes && mine.opponentMonopolyGain > 0) return now
  const premium = completes
    ? mine.ownMonopolyGain * (getDifficultyPreset(state, proposerId).tradeMonopolyAppetite - 1)
    : mine.receivedValue * PROGRESS_PREMIUM * timeToEarn(state)
  const cash = state.players.find((player) => player.id === proposerId)?.cash ?? 0
  const affordable = Math.max(0, cash - getInvestmentCashReserve(state, proposerId))
  return Math.max(now, Math.min(affordable, Math.floor(mine.score + premium)))
}

/**
 * Find one legal, affordable offer that completes a bot's colour group, or brings it closer once
 * the whole group is sold. It pays with cash, with streets the other player needs, or with both, and
 * is made only when both sides gain. Candidates and tie-breaks are ordered by board index.
 */
export function chooseComputerTradeProposal(
  state: GameState,
  proposerId: number,
): ComputerTradeProposal | null {
  const proposer = state.players.find((player) => player.id === proposerId)
  if (
    !proposer || proposer.bankrupt || proposer.controller !== 'computer' ||
    state.players[state.current]?.id !== proposerId ||
    (state.phase !== 'decision' && state.phase !== 'endTurn') || state.trade || state.debt || state.auction
  ) return null

  const tracking = state.computerTradeTracking
  const proposalsThisTurn = tracking?.turnPlayerId === proposerId
    ? tracking.proposalsThisTurn
    : 0
  if (proposalsThisTurn >= MAX_COMPUTER_TRADE_PROPOSALS_PER_TURN) return null
  const rejectedOffers = tracking?.turnPlayerId === proposerId
    ? new Set(tracking.rejectedOffers)
    : new Set<string>()

  // A colour needs time to pay for itself; in the last round only the net worth counts.
  const time = timeToEarn(state)
  if (time === 0) return null

  const preset = getDifficultyPreset(state, proposerId)
  // Never spend the reserve needed for rent, repairs and outstanding obligations.
  const affordableCash = Math.max(0, proposer.cash - getInvestmentCashReserve(state, proposerId))
  if (!Number.isSafeInteger(affordableCash)) return null

  const edition = getEdition(state.editionId)
  const groups = Object.keys(edition.colourGroups).map((name) => groupIndexes(state, name))
    // A group containing buildings cannot be traded under the domain rules.
    .filter((indexes) => indexes.length >= 2 && !indexes.some((index) => Object.hasOwn(state.buildings, index)))
  const ownedBy = (indexes: readonly number[], playerId: number) => indexes.filter((index) => state.owners[index] === playerId)
  const candidates: (ComputerTradeProposal & { gain: number })[] = []

  for (const indexes of groups) {
    const owned = ownedBy(indexes, proposerId)
    if (owned.length === 0 || owned.length === indexes.length) continue
    const missing = indexes.filter((index) => state.owners[index] !== proposerId)
    // Until the group is sold out, the missing street may still be landed on.
    if (missing.some((index) => state.owners[index] === undefined)) continue

    for (const recipient of state.players) {
      if (recipient.id === proposerId || recipient.bankrupt) continue
      const wanted = ownedBy(missing, recipient.id)
      if (wanted.length === 0 || refusedLately(state, proposerId, recipient.id, wanted)) continue
      const completes = wanted.length === missing.length
      const swaps = groups
        .filter((other) => other !== indexes && ownedBy(other, recipient.id).length > 0)
        .map((other) => ownedBy(other, proposerId))
        .filter((given) => given.length > 0 && given.length < 3)

      for (const given of [[], ...swaps]) {
        const offer = properties(given)
        const request = properties(wanted)
        // The offer is seen from both sides with the same measure; cash moves the balance to where both gain.
        const mine = evaluateTradeForRecipient(state, recipient.id, proposerId, request, offer)
        const theirs = evaluateTradeForRecipient(state, proposerId, recipient.id, offer, request)
        const appetite = completes
          ? mine.ownMonopolyGain * (preset.tradeMonopolyAppetite - 1) + mine.receivedValue * 0.25 * time
          : mine.receivedValue * PROGRESS_PREMIUM * time
        const most = Math.floor(mine.score + appetite)
        // The least a careful player would take, the same as in tradeRefusal.
        const opponentGains = theirs.opponentMonopolyGain > theirs.ownMonopolyGain
        const margin = Math.max(25, theirs.givenValue * 0.12, opponentGains ? theirs.opponentMonopolyGain * 0.35 : 0, opponentGains ? 50 : 0)
        const least = Math.ceil(margin - theirs.score)
        if (least > most) continue
        const balance = Math.min(affordableCash, Math.round(least + (most - least) * 0.25 * preset.tradeProposalFairness))
        if (balance < least) continue
        // A player who gets the better streets pays, but is not asked for the reserve.
        const spare = Math.max(0, recipient.cash - getInvestmentCashReserve(state, recipient.id))
        const cash = Math.max(balance, -spare)
        if (cash > most) continue
        const finalOffer = properties(given, Math.max(0, cash))
        const finalRequest = properties(wanted, Math.max(0, -cash))
        if (!validateTrade(state, proposerId, recipient.id, finalOffer, finalRequest)) continue
        if (rejectedOffers.has(getTradeOfferKey(proposerId, recipient.id, finalOffer, finalRequest))) continue
        // Nobody gets a whole colour from it on terms it would refuse itself.
        if (!completes && mine.opponentMonopolyGain > 0 && tradeRefusal(state, recipient.id, proposerId, finalRequest, finalOffer)) continue
        if (recipient.controller === 'computer' && tradeRefusal(state, proposerId, recipient.id, finalOffer, finalRequest)) continue
        candidates.push({
          recipientId: recipient.id,
          offer: finalOffer,
          request: finalRequest,
          propertyIndex: wanted[0],
          cashOffer: finalOffer.cash,
          gain: (completes ? 1_000_000 : 0) + most - cash,
        })
      }
    }
  }

  candidates.sort((a, b) =>
    b.gain - a.gain ||
    a.propertyIndex - b.propertyIndex ||
    a.recipientId - b.recipientId,
  )
  if (candidates.length === 0) return null
  const { gain: _gain, ...best } = candidates[0]
  return best
}
