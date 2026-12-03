import {
  buy,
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
  rollAndMove,
  rollForDoubles,
  sellBuilding,
  mortgageProperty,
  unmortgageProperty,
  useJailCard,
} from '../rules'
import { chooseAuctionBid } from './auction-strategy'
import { chooseDebtLiquidationAction } from './debt-strategy'
import { chooseHouseToBuild, chooseHotelToBuild } from './building-strategy'
import { choosePropertyToUnmortgage } from './unmortgage-strategy'
import { chooseComputerAction, type RandomSource } from './index'
import type { GameState } from '../state'

/** Resolve the stable player id responsible for the current blocking phase. */
export function getComputerActorId(state: GameState): number | undefined {
  if (state.phase === 'gameOver' || state.phase === 'trade') return undefined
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
): GameState {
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

  // Each invocation performs at most one domain transition. A candidate is
  // accepted only when the authoritative rule function advances the state;
  // stale or invalid strategy output falls through instead of stalling the
  // outer automation loop on an unchanged state.
  const unmortgage = manageInvestments ? choosePropertyToUnmortgage(state, actorId) : null
  if (unmortgage) {
    const next = unmortgageProperty(state, unmortgage.propertyIndex)
    if (next !== state) return next
  }

  const hotel = manageInvestments ? chooseHotelToBuild(state, actorId) : null
  if (hotel) {
    const next = buildHotel(state, hotel.propertyIndex)
    if (next !== state) return next
  }

  const building = manageInvestments ? chooseHouseToBuild(state, actorId) : null
  if (building) {
    const next = buildHouse(state, building.propertyIndex)
    if (next !== state) return next
  }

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
