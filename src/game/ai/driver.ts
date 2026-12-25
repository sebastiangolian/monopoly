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
  missingMoney,
  pass,
  payBail,
  payDebt,
  placeAuctionBid,
  rejectTrade,
  proposeTrade,
  rollAndMove,
  rollForDoubles,
  sellBuilding,
  sellColour,
  mortgageProperty,
  unmortgageProperty,
  useJailCard,
} from '../rules'
import { chooseAuctionBid } from './auction-strategy'
import { tradeRefusal } from './trade-strategy'
import { chooseComputerTradeProposal } from './trade-proposal'
import { chooseDebtLiquidationAction, chooseMortgagesForPurchase } from './debt-strategy'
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
    // The form told a person what this computer thinks of the offer, so an easy one keeps its word.
    const fromPerson = state.players.find((player) => player.id === proposerId)?.controller === 'human'
    if (!fromPerson && shouldMakeSuboptimalMove(preset, difficultyRandom)) return rejectTrade(state, recipientId, 'unfavourable')
    const refusal = tradeRefusal(state, proposerId, recipientId, offer, request)
    return refusal ? rejectTrade(state, recipientId, refusal) : acceptTrade(state, recipientId, 'favourable')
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
    if (liquidation.type === 'sellColour') {
      const liquidated = sellColour(state, liquidation.propertyIndex)
      return canPayDebt(liquidated) ? payDebt(liquidated) : liquidated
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

  if (state.phase === 'decision' && missingMoney(state) !== null) {
    // The money is for the auction, where the space is often cheaper. In thousands of simulated games this won about
    // 5 games more of every 100 in which it happened; buying the space at once won 4 fewer. Without auctions it is
    // now or never.
    const mortgages = actor.difficulty === 'hard' ? chooseMortgagesForPurchase(state, actorId) : []
    if (mortgages.length === 0) return pass(state)
    // All at once: with the price in hand but nothing for a bid the first ones would be in vain.
    const raised = mortgages.reduce(mortgageProperty, state)
    return raised.houseRules?.includes('noAuctions') && canBuy(raised) ? buy(raised) : raised
  }

  const deliberatelySuboptimal = state.phase === 'decision' &&
    shouldMakeSuboptimalMove(getDifficultyPreset(state, actorId), difficultyRandom)

  const hasPurchaseOpportunity = state.phase === 'decision' && canBuy(state)
  const prioritizePurchase = hasPurchaseOpportunity && actor.difficulty === 'hard'
  // Once every space is sold no turn stops at a purchase any more, so offers are also made before the turn ends.
  if ((state.phase === 'decision' && !deliberatelySuboptimal && !prioritizePurchase) || state.phase === 'endTurn') {
    const proposal = chooseComputerTradeProposal(state, actorId)
    if (proposal && !(state.phase === 'endTurn' && shouldMakeSuboptimalMove(getDifficultyPreset(state, actorId), difficultyRandom))) {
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
