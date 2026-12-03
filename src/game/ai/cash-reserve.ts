import { getEdition } from '../../editions'
import { calculateRent } from '../rules'
import type { GameState } from '../state'

export type CashReserve = {
  /** The legacy 15% starting-cash floor, adjusted for the stage of the game. */
  base: number
  /** Conservative exposure to rents opponents can reach on their next roll. */
  rentRisk: number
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
 * Estimate the cash buffer needed to survive the next circuit of opponents.
 *
 * The calculation is deterministic: it uses the current serialized board,
 * exact edition rent tables and the 2d6 probability distribution. For each
 * active opponent it evaluates every possible next landing, then combines
 * expected exposure with half of the single worst reachable rent. This avoids
 * both ignoring dangerous developed groups and reserving the full worst-case
 * rent on every opponent's turn.
 */
export function calculateCashReserve(state: GameState, playerId: number): CashReserve {
  const edition = getEdition(state.editionId)
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (!player || player.bankrupt) {
    return { base: 0, rentRisk: 0, obligations: 0, total: 0, ownedProperties: 0 }
  }

  const purchasable = edition.spaces.filter(({ space }) =>
    space.type === 'property' || space.type === 'railroad' || space.type === 'utility',
  ).length
  const ownedProperties = Object.values(state.owners).filter((ownerId) => ownerId === playerId).length
  const ownedCount = Object.keys(state.owners).length
  const activePlayers = state.players.filter((candidate) => !candidate.bankrupt).length
  const lateGame = activePlayers <= 2 || (purchasable > 0 && ownedCount / purchasable >= 0.6)
  const base = Math.round(edition.economy.startingCash * 0.15 * (lateGame ? 1.25 : 1))

  const boardSize = edition.spaces.length
  let expectedRent = 0
  let worstReachableRent = 0

  for (const opponent of state.players) {
    if (opponent.bankrupt || opponent.id === playerId) continue

    for (const outcome of DICE_OUTCOMES) {
      const landingIndex = (opponent.position + outcome.total) % boardSize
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
  }

  const rentRisk = Math.ceil(Math.max(expectedRent * 2, worstReachableRent * 0.5))

  const currentDebt = state.debt?.debtorId === playerId ? state.debt.amount : 0
  const queuedDebt = state.pendingPayments
    .filter((payment) => payment.debtorId === playerId)
    .reduce((total, payment) => total + payment.amount, 0)
  const obligations = currentDebt + queuedDebt

  return {
    base,
    rentRisk,
    obligations,
    total: base + rentRisk + obligations,
    ownedProperties,
  }
}

/** Convenience accessor for callers that only need the amount to preserve. */
export function getCashReserve(state: GameState, playerId: number): number {
  return calculateCashReserve(state, playerId).total
}
