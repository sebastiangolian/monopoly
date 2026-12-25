import { getEdition } from '../../editions'
import { mortgageProperty, sellBuilding, sellColour } from '../rules'
import type { GameState } from '../state'
import { getDifficultyPreset } from './difficulty'

export type DebtLiquidationAction =
  | { type: 'sellBuilding'; propertyIndex: number }
  | { type: 'sellColour'; propertyIndex: number }
  | { type: 'mortgageProperty'; propertyIndex: number }
  | { type: 'none' }

/** Choose one legal liquidation step; domain rules remain responsible for legality. */
export function chooseDebtLiquidationAction(state: GameState, playerId: number): DebtLiquidationAction {
  if (state.phase !== 'debt' || state.debt?.debtorId !== playerId) return { type: 'none' }

  const difficulty = getDifficultyPreset(state, playerId)
  const ownedIndexes = Object.keys(state.owners)
    .map(Number)
    .filter((index) => state.owners[index] === playerId)
    .sort((a, b) => a - b)

  // Easy liquidates buildings first; Normal preserves the established policy.
  // Hard tries mortgages before sacrificing developed streets.
  const buildingIndexes = ownedIndexes
    .filter((index) => Object.hasOwn(state.buildings, index))
    .sort((a, b) => {
      const level = (value: number | 'hotel' | undefined) => value === 'hotel' ? 5 : value ?? 0
      return level(state.buildings[b]) - level(state.buildings[a]) || a - b
    })
  const sellBuildingFirst = difficulty.debtBuildingPreservation < 0.5
  if (sellBuildingFirst) {
    for (const propertyIndex of buildingIndexes) {
      if (sellBuilding(state, propertyIndex) !== state) return { type: 'sellBuilding', propertyIndex }
    }
  }

  const edition = getEdition(state.editionId)
  const groupIndexes = (group: string) => {
    const ids = edition.colourGroups[group as keyof typeof edition.colourGroups] ?? []
    return ids.map((id) => edition.spaces.findIndex((entry) => entry.id === id)).filter((index) => index >= 0)
  }
  const mortgageCandidates = ownedIndexes
    .filter((index) => !state.mortgaged.includes(index))
    .map((index) => {
      const space = edition.spaces[index]?.space
      if (!space || !['property', 'railroad', 'utility'].includes(space.type)) return null
      const entry = edition.spaces[index]
      const price = edition.pricing.mode === 'custom'
        ? edition.pricing.prices?.[entry.id] ?? ('price' in space ? space.price : 0)
        : ('price' in space ? space.price : 0)
      let strategicPremium = 0
      if (space.type === 'property') {
        const group = groupIndexes(space.group)
        const ownedCount = group.filter((member) => state.owners[member] === playerId).length
        // Retain a complete colour set ahead of isolated streets.
        if (group.length > 0 && ownedCount === group.length) strategicPremium += price * 2.5
      } else if (space.type === 'railroad') {
        const count = edition.spaces.filter((candidate, candidateIndex) =>
          candidate.space.type === 'railroad' && state.owners[candidateIndex] === playerId,
        ).length
        strategicPremium += price * Math.max(0, count - 1) * 0.35
      } else {
        const count = edition.spaces.filter((candidate, candidateIndex) =>
          candidate.space.type === 'utility' && state.owners[candidateIndex] === playerId,
        ).length
        strategicPremium += price * Math.max(0, count - 1) * 0.25
      }
      return { index, score: price + strategicPremium }
    })
    .filter((candidate): candidate is { index: number; score: number } => candidate !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)

  for (const candidate of mortgageCandidates) {
    if (mortgageProperty(state, candidate.index) !== state) {
      return { type: 'mortgageProperty', propertyIndex: candidate.index }
    }
  }

  if (!sellBuildingFirst) {
    for (const propertyIndex of buildingIndexes) {
      if (sellBuilding(state, propertyIndex) !== state) return { type: 'sellBuilding', propertyIndex }
    }
  }

  // Hotels are left when the bank has no houses to swap them for; a whole colour can still be sold.
  for (const propertyIndex of buildingIndexes) {
    if (sellColour(state, propertyIndex) !== state) return { type: 'sellColour', propertyIndex }
  }

  return { type: 'none' }
}
