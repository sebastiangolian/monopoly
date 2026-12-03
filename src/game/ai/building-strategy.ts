import { getEdition } from '../../editions'
import { availableHotelSupply, availableHouseSupply, calculateRent } from '../rules'
import type { GameState } from '../state'
import { getInvestmentCashReserve } from './cash-reserve'
import { getDifficultyPreset } from './difficulty'

const DICE_OUTCOMES: readonly { total: number; ways: number }[] = [
  { total: 2, ways: 1 }, { total: 3, ways: 2 }, { total: 4, ways: 3 },
  { total: 5, ways: 4 }, { total: 6, ways: 5 }, { total: 7, ways: 6 },
  { total: 8, ways: 5 }, { total: 9, ways: 4 }, { total: 10, ways: 3 },
  { total: 11, ways: 2 }, { total: 12, ways: 1 },
]

type BuildingCandidate = {
  propertyIndex: number
  cost: number
  expectedRentIncrease: number
  score: number
  currentLevel: number | 'hotel'
}

/** Edition-aware cost for one house on a colour group. */
function houseCost(state: GameState, group: string): number {
  const edition = getEdition(state.editionId)
  if (edition.pricing.mode === 'custom') {
    return edition.pricing.houseCosts[group as keyof typeof edition.pricing.houseCosts]
  }
  const classicCosts: Record<string, number> = {
    brown: 50, lightBlue: 50, pink: 100, orange: 100,
    red: 150, yellow: 150, green: 200, darkBlue: 200,
  }
  return classicCosts[group] ?? 0
}

function expectedRentIncrease(state: GameState, playerId: number, propertyIndex: number): number {
  const edition = getEdition(state.editionId)
  const spaces = edition.spaces.map(({ space }) => space)
  const opponents = state.players.filter((player) => !player.bankrupt && player.id !== playerId)
  const currentLevel = state.buildings[propertyIndex]
  const nextBuildings = { ...state.buildings, [propertyIndex]: (typeof currentLevel === 'number' ? currentLevel : 0) + 1 as 1 | 2 | 3 | 4 }
  let increase = 0

  for (const opponent of opponents) {
    for (const outcome of DICE_OUTCOMES) {
      const landingIndex = (opponent.position + outcome.total) % spaces.length
      if (landingIndex !== propertyIndex) continue
      const before = calculateRent(landingIndex, state.owners, outcome.total, state.mortgaged, state.buildings, edition)
      const after = calculateRent(landingIndex, state.owners, outcome.total, state.mortgaged, nextBuildings, edition)
      increase += (after - before) * outcome.ways / 36
    }
  }
  const longRunBefore = calculateRent(propertyIndex, state.owners, 7, state.mortgaged, state.buildings, edition)
  const longRunAfter = calculateRent(propertyIndex, state.owners, 7, state.mortgaged, nextBuildings, edition)
  increase += (longRunAfter - longRunBefore) * opponents.length / spaces.length
  return increase
}

/**
 * Select the most profitable legal house investment while preserving the
 * dynamic cash reserve. Only the least-developed streets in each complete,
 * unmortgaged group are candidates, matching the domain's even-building rule.
 */
export function chooseHouseToBuild(state: GameState, playerId: number): BuildingCandidate | null {
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    !player || player.bankrupt || player.controller !== 'computer' ||
    state.players[state.current]?.id !== playerId ||
    !['jail', 'roll', 'decision', 'endTurn'].includes(state.phase) ||
    availableHouseSupply(state) < 1
  ) return null

  const spaces = getEdition(state.editionId).spaces.map(({ space }) => space)
  const groups = new Map<string, number[]>()
  spaces.forEach((space, index) => {
    if (space.type !== 'property') return
    const indexes = groups.get(space.group) ?? []
    indexes.push(index)
    groups.set(space.group, indexes)
  })

  const buildingAppetite = getDifficultyPreset(state, playerId).buildingAppetite
  const reserve = Math.ceil(getInvestmentCashReserve(state, playerId) / buildingAppetite)
  const candidates: BuildingCandidate[] = []

  for (const [groupName, indexes] of groups) {
    if (indexes.some((index) =>
      state.owners[index] !== playerId || state.mortgaged.includes(index),
    )) continue

    const levels = indexes.map((index) => state.buildings[index] ?? 0)
    const numericLevels = levels.filter((level): level is 1 | 2 | 3 | 4 => typeof level === 'number')
    if (numericLevels.length !== indexes.length || numericLevels.some((level) => level < 0 || level > 4)) continue
    const minimumLevel = Math.min(...numericLevels)
    if (minimumLevel >= 4) continue

    for (const propertyIndex of indexes) {
      const currentLevel = state.buildings[propertyIndex] ?? 0
      if (typeof currentLevel !== 'number' || currentLevel !== minimumLevel) continue

      const cost = houseCost(state, groupName)
      if (!Number.isFinite(cost) || cost <= 0 || player.cash - cost < reserve) continue

      const projectedState: GameState = {
        ...state,
        buildings: {
          ...state.buildings,
          [propertyIndex]: (currentLevel + 1) as 1 | 2 | 3 | 4,
        },
        players: state.players.map((candidate) => candidate.id === playerId
          ? { ...candidate, cash: candidate.cash - cost }
          : candidate),
      }
      if (player.cash - cost < getInvestmentCashReserve(projectedState, playerId) / buildingAppetite) continue

      const rentIncrease = expectedRentIncrease(state, playerId, propertyIndex)
      // The third house often causes the largest rent jump; modestly prefer it
      // when its expected return is otherwise comparable.
      const levelMultiplier = currentLevel === 3 ? 1.4 : currentLevel === 2 ? 1.2 : currentLevel === 1 ? 1.05 : 1
      const score = rentIncrease * levelMultiplier * buildingAppetite / cost
      if (rentIncrease <= 0) continue

      candidates.push({ propertyIndex, cost, expectedRentIncrease: rentIncrease, score, currentLevel })
    }
  }

  candidates.sort((a, b) =>
    b.score - a.score ||
    b.expectedRentIncrease - a.expectedRentIncrease ||
    a.propertyIndex - b.propertyIndex,
  )
  return candidates[0] ?? null
}


/**
 * Evaluate upgrading a four-house street to a hotel. The upgrade releases
 * four houses back to the bank, so it does not depend on spare house supply.
 */
export function chooseHotelToBuild(state: GameState, playerId: number): BuildingCandidate | null {
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    !player || player.bankrupt || player.controller !== 'computer' ||
    state.players[state.current]?.id !== playerId ||
    !['jail', 'roll', 'decision', 'endTurn'].includes(state.phase) ||
    availableHotelSupply(state) < 1
  ) return null

  const edition = getEdition(state.editionId)
  const buildingAppetite = getDifficultyPreset(state, playerId).buildingAppetite
  const spaces = edition.spaces.map(({ space }) => space)
  const groups = new Map<string, number[]>()
  spaces.forEach((space, index) => {
    if (space.type !== 'property') return
    const indexes = groups.get(space.group) ?? []
    indexes.push(index)
    groups.set(space.group, indexes)
  })

  const candidates: BuildingCandidate[] = []
  for (const [groupName, indexes] of groups) {
    if (indexes.some((index) =>
      state.owners[index] !== playerId || state.mortgaged.includes(index),
    )) continue

    const levels = indexes.map((index) => state.buildings[index] ?? 0)
    if (levels.some((level) => level !== 4 && level !== 'hotel')) continue

    const cost = houseCost(state, groupName)
    if (!Number.isFinite(cost) || cost <= 0 || player.cash - cost < getInvestmentCashReserve(state, playerId) / getDifficultyPreset(state, playerId).buildingAppetite) continue

    for (const propertyIndex of indexes) {
      if (state.buildings[propertyIndex] !== 4) continue
      const projectedState: GameState = {
        ...state,
        buildings: { ...state.buildings, [propertyIndex]: 'hotel' },
        players: state.players.map((candidate) => candidate.id === playerId
          ? { ...candidate, cash: candidate.cash - cost }
          : candidate),
      }
      if (player.cash - cost < getInvestmentCashReserve(projectedState, playerId) / getDifficultyPreset(state, playerId).buildingAppetite) continue

      const nextBuildings = { ...state.buildings, [propertyIndex]: 'hotel' as const }
      let expectedIncrease = 0
      for (const opponent of state.players.filter((candidate) =>
        !candidate.bankrupt && candidate.id !== playerId,
      )) {
        for (const outcome of DICE_OUTCOMES) {
          const landingIndex = (opponent.position + outcome.total) % spaces.length
          if (landingIndex !== propertyIndex) continue
          const before = calculateRent(
            landingIndex, state.owners, outcome.total, state.mortgaged, state.buildings, edition,
          )
          const after = calculateRent(
            landingIndex, state.owners, outcome.total, state.mortgaged, nextBuildings, edition,
          )
          expectedIncrease += (after - before) * outcome.ways / 36
        }
      }
      const longRunBefore = calculateRent(
        propertyIndex, state.owners, 7, state.mortgaged, state.buildings, edition,
      )
      const longRunAfter = calculateRent(
        propertyIndex, state.owners, 7, state.mortgaged, nextBuildings, edition,
      )
      expectedIncrease += (longRunAfter - longRunBefore) *
        state.players.filter((candidate) => !candidate.bankrupt && candidate.id !== playerId).length /
        spaces.length
      if (expectedIncrease <= 0) continue

      // Hotels return four houses to the bank; score the rent gain per cash unit.
      candidates.push({
        propertyIndex,
        cost,
        expectedRentIncrease: expectedIncrease,
        score: expectedIncrease * buildingAppetite / cost,
        currentLevel: 4,
      })
    }
  }

  candidates.sort((a, b) =>
    b.score - a.score ||
    b.expectedRentIncrease - a.expectedRentIncrease ||
    a.propertyIndex - b.propertyIndex,
  )
  return candidates[0] ?? null
}
