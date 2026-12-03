import { getEdition } from '../../editions'
import { calculateRent } from '../rules'
import type { GameState } from '../state'
import { getInvestmentCashReserve } from './cash-reserve'

const DICE_OUTCOMES: readonly { total: number; ways: number }[] = [
  { total: 2, ways: 1 }, { total: 3, ways: 2 }, { total: 4, ways: 3 },
  { total: 5, ways: 4 }, { total: 6, ways: 5 }, { total: 7, ways: 6 },
  { total: 8, ways: 5 }, { total: 9, ways: 4 }, { total: 10, ways: 3 },
  { total: 11, ways: 2 }, { total: 12, ways: 1 },
]

export type UnmortgageCandidate = {
  propertyIndex: number
  principal: number
  interest: number
  cost: number
  expectedRentIncrease: number
  groupRecoveryBonus: number
  score: number
}

function roundMortgage(value: number, rounding: 'ceil' | 'floor' | 'round'): number {
  if (rounding === 'ceil') return Math.ceil(value)
  if (rounding === 'floor') return Math.floor(value)
  return Math.round(value)
}

/** Reproduce the edition's domain mortgage valuation, including custom overrides. */
function mortgagePrincipal(state: GameState, propertyIndex: number): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[propertyIndex]
  if (!entry || !('price' in entry.space)) return 0
  const override = edition.pricing.mode === 'custom'
    ? edition.pricing.mortgageValues?.[entry.id]
    : undefined
  const price = edition.pricing.mode === 'custom'
    ? edition.pricing.prices?.[entry.id] ?? entry.space.price
    : entry.space.price
  return override ?? roundMortgage(
    price * edition.mortgage.valueRatio,
    edition.mortgage.rounding,
  )
}

function expectedRentAfterUnmortgage(state: GameState, playerId: number, propertyIndex: number): number {
  const edition = getEdition(state.editionId)
  const opponents = state.players.filter((player) => !player.bankrupt && player.id !== playerId)
  const mortgaged = state.mortgaged.filter((index) => index !== propertyIndex)
  let expected = 0

  for (const opponent of opponents) {
    for (const outcome of DICE_OUTCOMES) {
      const landingIndex = (opponent.position + outcome.total) % edition.spaces.length
      if (landingIndex !== propertyIndex) continue
      const before = calculateRent(
        landingIndex, state.owners, outcome.total, state.mortgaged, state.buildings, edition,
      )
      const after = calculateRent(
        landingIndex, state.owners, outcome.total, mortgaged, state.buildings, edition,
      )
      expected += (after - before) * outcome.ways / 36
    }
  }
  const longRunBefore = calculateRent(
    propertyIndex, state.owners, 7, state.mortgaged, state.buildings, edition,
  )
  const longRunAfter = calculateRent(
    propertyIndex, state.owners, 7, mortgaged, state.buildings, edition,
  )
  expected += (longRunAfter - longRunBefore) * opponents.length / edition.spaces.length
  return expected
}

/**
 * Select the best safe mortgage release. Costs include edition-specific
 * principal and interest; expected rent is measured over opponents' next rolls.
 */
export function choosePropertyToUnmortgage(
  state: GameState,
  playerId: number,
): UnmortgageCandidate | null {
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    !player || player.bankrupt || player.controller !== 'computer' ||
    state.players[state.current]?.id !== playerId ||
    !['roll', 'endTurn'].includes(state.phase)
  ) return null

  const edition = getEdition(state.editionId)
  const candidates: UnmortgageCandidate[] = []
  const reserve = getInvestmentCashReserve(state, playerId)
  const investmentBuffer = Math.ceil(reserve * 0.5)

  for (const propertyIndex of state.mortgaged) {
    if (state.owners[propertyIndex] !== playerId) continue
    const entry = edition.spaces[propertyIndex]
    if (!entry || !['property', 'railroad', 'utility'].includes(entry.space.type)) continue

    const principal = mortgagePrincipal(state, propertyIndex)
    const interest = roundMortgage(principal * edition.mortgage.interestRate, edition.mortgage.rounding)
    const cost = principal + interest
    if (!Number.isFinite(cost) || cost <= 0 || player.cash - cost < reserve + investmentBuffer) continue

    const projectedState: GameState = {
      ...state,
      mortgaged: state.mortgaged.filter((index) => index !== propertyIndex),
      players: state.players.map((candidate) => candidate.id === playerId
        ? { ...candidate, cash: candidate.cash - cost }
        : candidate),
    }
    if (player.cash - cost < getInvestmentCashReserve(projectedState, playerId) + investmentBuffer) continue

    const expectedRentIncrease = expectedRentAfterUnmortgage(state, playerId, propertyIndex)
    let groupRecoveryBonus = 0
    if (entry.space.type === 'property') {
      const groupName = entry.space.group
      const groupIndexes = edition.spaces
        .map((candidate, index) => ({ candidate, index }))
        .filter(({ candidate }) =>
          candidate.space.type === 'property' && candidate.space.group === groupName,
        )
        .map(({ index }) => index)
      const completeOwnership = groupIndexes.length > 0 &&
        groupIndexes.every((index) => state.owners[index] === playerId)
      const otherMortgages = groupIndexes.filter((index) =>
        index !== propertyIndex && state.mortgaged.includes(index),
      )
      if (completeOwnership && otherMortgages.length === 0) {
        groupRecoveryBonus = Math.max(expectedRentIncrease * 0.5, cost * 0.05)
      }
    }

    const strategicReturn = expectedRentIncrease + groupRecoveryBonus
    if (strategicReturn <= 0) continue
    candidates.push({
      propertyIndex, principal, interest, cost, expectedRentIncrease,
      groupRecoveryBonus, score: strategicReturn / cost,
    })
  }

  candidates.sort((a, b) =>
    b.score - a.score ||
    b.expectedRentIncrease - a.expectedRentIncrease ||
    a.cost - b.cost ||
    a.propertyIndex - b.propertyIndex,
  )
  return candidates[0] ?? null
}
