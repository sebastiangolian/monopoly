import {
  acceptTrade,
  buy,
  canBuy,
  buildHouse,
  buildHotel,
  canPayDebt,
  declareBankruptcy,
  dropOutOfAuction,
  endTurn,
  pass,
  payBail,
  payDebt,
  placeAuctionBid,
  rejectTrade,
  proposeTrade,
  rollAndMove,
  rollForDoubles,
  sellBuilding,
  mortgageProperty,
  unmortgageProperty,
  useJailCard,
} from '../rules'
import { chooseAuctionBid } from './auction-strategy'
import { evaluateTradeForRecipient } from './trade-strategy'
import { chooseComputerTradeProposal } from './trade-proposal'
import { chooseDebtLiquidationAction } from './debt-strategy'
import { chooseHouseToBuild, chooseHotelToBuild } from './building-strategy'
import { choosePropertyToUnmortgage } from './unmortgage-strategy'
import { chooseComputerAction, type RandomSource } from './index'
import type { GameState } from '../state'
import { getDifficultyPreset, shouldMakeSuboptimalMove } from './difficulty'

/** Resolve the stable player id responsible for the current blocking phase. */
export function getComputerActorId(state: GameState): number | undefined {
  if (state.phase === 'gameOver') return undefined
  if (state.phase === 'trade') return state.trade?.recipientId
  if (state.phase === 'debt') return state.debt?.debtorId
  if (state.phase === 'auction') return state.auction?.currentBidderId ?? undefined
  return state.players[state.current]?.id
}

/**
 * Apply one decision step for the computer that currently owns the decision.
 * Debt liquidation is followed by immediate settlement when the proceeds cover
 * the active obligation; auction transitions still perform one bid or dropout.
 */
export function advanceComputerState(
  state: GameState,
  random: RandomSource = Math.random,
  manageInvestments = true,
  difficultyRandom: RandomSource = random,
): GameState {
  if (state.phase === 'trade' && state.trade) {
    const { proposerId, recipientId, offer, request } = state.trade
    const recipient = state.players.find((player) => player.id === recipientId)
    if (!recipient || recipient.bankrupt || recipient.controller !== 'computer') return state
    const preset = getDifficultyPreset(state, recipientId)
    if (shouldMakeSuboptimalMove(preset, difficultyRandom)) return rejectTrade(state, recipientId, 'unfavourable')
    const evaluation = evaluateTradeForRecipient(state, proposerId, recipientId, offer, request)
    const createsOpponentMonopoly = evaluation.opponentMonopolyGain > evaluation.ownMonopolyGain
    const monopolyRisk = createsOpponentMonopoly &&
      evaluation.score < Math.max(50, evaluation.opponentMonopolyGain * 0.35 * preset.tradeMonopolyPenalty)
    const acceptanceThreshold = Math.max(25, Math.round(evaluation.givenValue * 0.08 * preset.tradeAcceptanceThreshold))
    if (monopolyRisk) return rejectTrade(state, recipientId, 'monopolyRisk')
    if (evaluation.score >= acceptanceThreshold) return acceptTrade(state, recipientId, 'favourable')
    return rejectTrade(state, recipientId, 'unfavourable')
  }

  const actorId = getComputerActorId(state)
  if (actorId === undefined) return state
  const actor = state.players.find((player) => player.id === actorId)
  if (!actor || actor.bankrupt || actor.controller !== 'computer') return state

  if (state.phase === 'debt') {
    if (canPayDebt(state)) return payDebt(state)
    const liquidation = chooseDebtLiquidationAction(state, actorId)
    if (liquidation.type === 'sellBuilding') {
      const liquidated = sellBuilding(state, liquidation.propertyIndex)
      return liquidated !== state && canPayDebt(liquidated) ? payDebt(liquidated) : liquidated
    }
    if (liquidation.type === 'mortgageProperty') {
      const liquidated = mortgageProperty(state, liquidation.propertyIndex)
      return liquidated !== state && canPayDebt(liquidated) ? payDebt(liquidated) : liquidated
    }
    return declareBankruptcy(state)
  }
  if (state.phase === 'auction') {
    const decision = chooseAuctionBid(state, actorId)
    return decision.bid === null
      ? dropOutOfAuction(state, actorId)
      : placeAuctionBid(state, actorId, decision.bid)
  }

  const deliberatelySuboptimal = state.phase === 'decision' &&
    shouldMakeSuboptimalMove(getDifficultyPreset(state, actorId), difficultyRandom)

  const hasPurchaseOpportunity = state.phase === 'decision' && canBuy(state)
  const prioritizePurchase = hasPurchaseOpportunity && actor.difficulty === 'hard'
  if (state.phase === 'decision' && !deliberatelySuboptimal && !prioritizePurchase) {
    const proposal = chooseComputerTradeProposal(state, actorId)
    if (proposal) {
      const next = proposeTrade(
        state, actorId, proposal.recipientId, proposal.offer, proposal.request,
      )
      if (next !== state) return next
    }
  }

  // Each invocation performs at most one domain transition. A candidate is
  // accepted only when the authoritative rule function advances the state;
  // stale or invalid strategy output falls through instead of stalling the
  // outer automation loop on an unchanged state.
  const unmortgage = manageInvestments && !deliberatelySuboptimal && !prioritizePurchase ? choosePropertyToUnmortgage(state, actorId) : null
  if (unmortgage) {
    const next = unmortgageProperty(state, unmortgage.propertyIndex)
    if (next !== state) return next
  }

  const hotel = manageInvestments && !deliberatelySuboptimal && !prioritizePurchase ? chooseHotelToBuild(state, actorId) : null
  if (hotel) {
    const next = buildHotel(state, hotel.propertyIndex)
    if (next !== state) return next
  }

  const building = manageInvestments && !deliberatelySuboptimal && !prioritizePurchase ? chooseHouseToBuild(state, actorId) : null
  if (building) {
    const next = buildHouse(state, building.propertyIndex)
    if (next !== state) return next
  }

  const action = chooseComputerAction(state, actorId, random, state.phase === 'decision', deliberatelySuboptimal)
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

/**
 * Resolve consecutive computer decisions synchronously until the next human
 * decision (including blocking trade, debt, and auction phases) or game over.
 * The hard action limit protects the UI from malformed or non-progressing games.
 */
export function advanceComputerUntilHumanTurn(
  initialState: GameState,
  random: RandomSource = Math.random,
  maxActions = 10_000,
  onAction?: (state: GameState) => void,
): GameState {
  let state = initialState
  for (let action = 0; action < maxActions; action += 1) {
    if (state.phase === 'gameOver') return state
    const actorId = getComputerActorId(state)
    if (actorId === undefined) return state
    const actor = state.players.find((player) => player.id === actorId)
    if (!actor || actor.bankrupt || actor.controller !== 'computer') return state

    const next = advanceComputerState(state, random)
    if (next === state) return state
    state = next
    onAction?.(state)
  }
  return state
}
