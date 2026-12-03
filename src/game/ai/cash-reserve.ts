import { getEdition } from '../../editions'
import { calculateRepairCost, calculateRent } from '../rules'
import type { GameState } from '../state'
import { getDifficultyPreset } from './difficulty'

export type CashReserve = {
  /** The 35% starting-cash floor, adjusted for the stage of the game. */
  base: number
  /** Conservative exposure to rent this player may owe on their next roll. */
  rentRisk: number
  /** Worst repair-card exposure from the player's current buildings. */
  repairRisk: number
  /** Current and queued payments owed by this player. */
  obligations: number
  /** Final amount that investment decisions must leave untouched. */
  total: number
  /** Number of this player's owned purchasable spaces, for diagnostics. */
  ownedProperties: number
}

const DICE_OUTCOMES: readonly { total: number; ways: number }[] = [
  { total: 2, ways: 1 },
  { total: 3, ways: 2 },
  { total: 4, ways: 3 },
  { total: 5, ways: 4 },
  { total: 6, ways: 5 },
  { total: 7, ways: 6 },
  { total: 8, ways: 5 },
  { total: 9, ways: 4 },
  { total: 10, ways: 3 },
  { total: 11, ways: 2 },
  { total: 12, ways: 1 },
]

/**
 * Estimate the cash buffer needed to cover the player's next possible move.
 *
 * The calculation is deterministic: it uses the current board, exact edition
 * rent tables and the 2d6 probability distribution. It combines expected
 * exposure with the worst reachable rent; opponent landings are income rather
 * than a liability.
 */
export function calculateCashReserve(state: GameState, playerId: number): CashReserve {
  const edition = getEdition(state.editionId)
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (!player || player.bankrupt) {
    return { base: 0, rentRisk: 0, repairRisk: 0, obligations: 0, total: 0, ownedProperties: 0 }
  }

  const purchasable = edition.spaces.filter(({ space }) =>
    space.type === 'property' || space.type === 'railroad' || space.type === 'utility',
  ).length
  const ownedProperties = Object.values(state.owners).filter((ownerId) => ownerId === playerId).length
  const ownedCount = Object.keys(state.owners).length
  const activePlayers = state.players.filter((candidate) => !candidate.bankrupt).length
  const lateGame = activePlayers <= 2 || (purchasable > 0 && ownedCount / purchasable >= 0.6)
  const base = Math.round(edition.economy.startingCash * 0.35 * (lateGame ? 1.25 : 1))

  const boardSize = edition.spaces.length
  let expectedRent = 0
  let worstReachableRent = 0
  let worstBoardRent = 0

  // The reserve protects the computer's own next move: rent it may owe to
  // opponents. Rent paid by opponents to this player is income, not exposure.
  for (const outcome of DICE_OUTCOMES) {
    const landingIndex = (player.position + outcome.total) % boardSize
    if (state.owners[landingIndex] === playerId) continue

    const rent = calculateRent(
      landingIndex,
      state.owners,
      outcome.total,
      state.mortgaged,
      state.buildings,
      edition,
    )
    expectedRent += rent * outcome.ways / 36
    worstReachableRent = Math.max(worstReachableRent, rent)
  }

  // Keep enough liquidity for a high-rent landing later in the round too:
  // opponents act between this decision and the computer's next turn, so the
  // current-position-only dice window can materially understate exposure.
  for (let landingIndex = 0; landingIndex < boardSize; landingIndex += 1) {
    if (state.owners[landingIndex] === undefined || state.owners[landingIndex] === playerId) continue
    const rent = calculateRent(
      landingIndex,
      state.owners,
      7,
      state.mortgaged,
      state.buildings,
      edition,
    )
    worstBoardRent = Math.max(worstBoardRent, rent)
  }

  const rentRisk = Math.ceil(Math.max(
    expectedRent * 2,
    worstReachableRent * 1.25,
    worstBoardRent * 1.25,
  ))

  const maximumRepairCost = [...edition.decks.chance, ...edition.decks.communityChest].reduce(
    (maximum, card) => card.effect.type === 'repair'
      ? Math.max(maximum, calculateRepairCost(
        state, playerId, card.effect.houseCost, card.effect.hotelCost,
      ))
      : maximum,
    0,
  )

  const repairRisk = Math.ceil(maximumRepairCost * 0.5)

  const currentDebt = state.debt?.debtorId === playerId ? state.debt.amount : 0
  const queuedDebt = state.pendingPayments
    .filter((payment) => payment.debtorId === playerId)
    .reduce((total, payment) => total + payment.amount, 0)
  const obligations = currentDebt + queuedDebt

  const reserveMultiplier = getDifficultyPreset(state, playerId).cashReserveMultiplier
  const adjustedBase = Math.round(base * reserveMultiplier)
  const adjustedRentRisk = Math.round(rentRisk * reserveMultiplier)
  const adjustedRepairRisk = Math.round(repairRisk * reserveMultiplier)

  return {
    base: adjustedBase,
    rentRisk: adjustedRentRisk,
    repairRisk: adjustedRepairRisk,
    obligations,
    total: adjustedBase + adjustedRentRisk + adjustedRepairRisk + obligations,
    ownedProperties,
  }
}

/** Convenience accessor for callers that only need the amount to preserve. */
export function getCashReserve(state: GameState, playerId: number): number {
  const reserve = calculateCashReserve(state, playerId)
  return reserve.base + reserve.rentRisk + reserve.obligations
}

/** Investment decisions also preserve a partial repair-card contingency. */
export function getInvestmentCashReserve(state: GameState, playerId: number): number {
  return calculateCashReserve(state, playerId).total
}
