import { getEdition } from '../../editions'
import { CLASSIC_RAILROAD_RENTS, CLASSIC_UTILITY_MULTIPLIERS, PROPERTY_RENT } from '../rents'
import type { GameState } from '../state'

export type PropertyValuation = {
  purchasePrice: number
  rentPotential: number
  groupCompletionBonus: number
  opponentDenialBonus: number
  collectionBonus: number
  total: number
}

const RENT_HORIZON = 4
const GROUP_COMPLETION_PREMIUM = 0.65
const OPPONENT_DENIAL_PREMIUM = 0.2

function priceFor(state: GameState, index: number): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || !('price' in entry.space)) return 0
  return edition.pricing.mode === 'custom'
    ? edition.pricing.prices?.[entry.id] ?? entry.space.price
    : entry.space.price
}

function propertyRents(state: GameState, index: number): readonly number[] {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[index]
  if (!entry || entry.space.type !== 'property') return []
  if (edition.pricing.mode === 'custom') {
    return edition.pricing.propertyRents[entry.id] ?? PROPERTY_RENT[index] ?? []
  }
  return PROPERTY_RENT[index] ?? []
}

function groupIndexes(state: GameState, group: string): number[] {
  const edition = getEdition(state.editionId)
  const ids = edition.colourGroups[group as keyof typeof edition.colourGroups] ?? []
  return ids.map((id) => edition.spaces.findIndex((entry) => entry.id === id)).filter((index) => index >= 0)
}

/**
 * Estimate a deterministic strategic value for an unowned purchasable space.
 * The score is a relative bidding signal, not a promise of future cash income.
 * It deliberately uses only the serializable game snapshot and edition data.
 */
export function valueProperty(state: GameState, playerId: number, propertyIndex: number): PropertyValuation {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[propertyIndex]
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    !player ||
    player.bankrupt ||
    !entry ||
    !['property', 'railroad', 'utility'].includes(entry.space.type) ||
    state.owners[propertyIndex] !== undefined
  ) {
    return {
      purchasePrice: 0,
      rentPotential: 0,
      groupCompletionBonus: 0,
      opponentDenialBonus: 0,
      collectionBonus: 0,
      total: 0,
    }
  }

  const purchasePrice = priceFor(state, propertyIndex)
  let rentPotential = 0
  let groupCompletionBonus = 0
  let opponentDenialBonus = 0
  let collectionBonus = 0

  if (entry.space.type === 'property') {
    const rents = propertyRents(state, propertyIndex)
    const group = groupIndexes(state, entry.space.group)
    const ownedByPlayer = group.filter((index) => state.owners[index] === playerId).length
    const completesGroup = group.length > 0 && ownedByPlayer === group.length - 1
    rentPotential = rents.length > 1 ? rents[0] + (rents[1] - rents[0]) * (completesGroup ? 0.5 : 0.25) : 0
    if (completesGroup) groupCompletionBonus = purchasePrice * GROUP_COMPLETION_PREMIUM

    const opponentProgress = state.players
      .filter((candidate) => !candidate.bankrupt && candidate.id !== playerId)
      .reduce((best, opponent) => Math.max(
        best,
        group.filter((index) => state.owners[index] === opponent.id).length,
      ), 0)
    if (group.length > 1 && opponentProgress > 0) {
      opponentDenialBonus = purchasePrice * OPPONENT_DENIAL_PREMIUM * opponentProgress / (group.length - 1)
    }
  } else if (entry.space.type === 'railroad') {
    const ownedRailroads = edition.spaces.reduce((count, candidate, index) =>
      count + (candidate.space.type === 'railroad' && state.owners[index] === playerId ? 1 : 0), 0)
    const rentTable = edition.pricing.mode === 'custom'
      ? edition.pricing.railroadRents
      : CLASSIC_RAILROAD_RENTS
    rentPotential = rentTable[Math.min(ownedRailroads, rentTable.length - 1)] ?? 0
    collectionBonus = purchasePrice * ownedRailroads * 0.18
  } else {
    const ownedUtilities = edition.spaces.reduce((count, candidate, index) =>
      count + (candidate.space.type === 'utility' && state.owners[index] === playerId ? 1 : 0), 0)
    const multipliers = edition.pricing.mode === 'custom'
      ? edition.pricing.utilityMultipliers
      : CLASSIC_UTILITY_MULTIPLIERS
    rentPotential = 7 * (multipliers[Math.min(ownedUtilities, multipliers.length - 1)] ?? 0)
    collectionBonus = purchasePrice * ownedUtilities * 0.12
  }

  const total = Math.round(
    purchasePrice +
    rentPotential * RENT_HORIZON +
    groupCompletionBonus +
    opponentDenialBonus +
    collectionBonus,
  )

  return {
    purchasePrice,
    rentPotential: Math.round(rentPotential * 100) / 100,
    groupCompletionBonus: Math.round(groupCompletionBonus),
    opponentDenialBonus: Math.round(opponentDenialBonus),
    collectionBonus: Math.round(collectionBonus),
    total,
  }
}
