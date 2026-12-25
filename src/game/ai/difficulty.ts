import type { ComputerDifficulty, GameState } from '../state'

export type DifficultyPreset = {
  cashReserveMultiplier: number
  purchaseReserveMultiplier: number
  auctionValuationMultiplier: number
  buildingAppetite: number
  tradeAcceptanceThreshold: number
  tradeMonopolyPenalty: number
  tradeProposalFairness: number
  /** How many times its bare value a computer pays for the last street of a group. */
  tradeMonopolyAppetite: number
  debtBuildingPreservation: number
  suboptimalMoveChance: number
}

/** Shared strategy parameters. Normal preserves the existing Stage 38 policy. */
export const COMPUTER_DIFFICULTY_PRESETS: Readonly<Record<'easy' | 'normal' | 'hard', DifficultyPreset>> = {
  easy: {
    cashReserveMultiplier: 1.2,
    purchaseReserveMultiplier: 1.2,
    auctionValuationMultiplier: 0.5,
    buildingAppetite: 0.5,
    tradeAcceptanceThreshold: 0.5,
    tradeMonopolyPenalty: 0.65,
    tradeProposalFairness: 0.8,
    tradeMonopolyAppetite: 1.5,
    debtBuildingPreservation: 0,
    suboptimalMoveChance: 0.65,
  },
  normal: {
    cashReserveMultiplier: 1,
    purchaseReserveMultiplier: 1,
    auctionValuationMultiplier: 1,
    buildingAppetite: 1,
    tradeAcceptanceThreshold: 1,
    tradeMonopolyPenalty: 1,
    tradeProposalFairness: 1,
    tradeMonopolyAppetite: 2.5,
    debtBuildingPreservation: 0,
    suboptimalMoveChance: 0,
  },
  hard: {
    cashReserveMultiplier: 0.8,
    purchaseReserveMultiplier: 0.45,
    auctionValuationMultiplier: 1.1,
    // Simulated games: with 1.7 hard computers lost about 7 of 10 games against the same computers with 6 or more.
    buildingAppetite: 10,
    tradeAcceptanceThreshold: 1.5,
    tradeMonopolyPenalty: 2,
    tradeProposalFairness: 0.5,
    tradeMonopolyAppetite: 3,
    debtBuildingPreservation: 1,
    suboptimalMoveChance: 0,
  },
}

/** Legacy medium saves and seats resolve to the new normal preset. */
export function normalizeDifficulty(difficulty: ComputerDifficulty | null | undefined): 'easy' | 'normal' | 'hard' {
  if (difficulty === 'easy' || difficulty === 'hard') return difficulty
  return 'normal'
}

export function getDifficultyPreset(
  state: GameState,
  playerId: number,
): DifficultyPreset {
  const player = state.players.find((candidate) => candidate.id === playerId)
  return COMPUTER_DIFFICULTY_PRESETS[normalizeDifficulty(player?.difficulty)]
}

/** Randomness is injected by the simulation/driver; invalid sources fail fast. */
export function shouldMakeSuboptimalMove(
  preset: DifficultyPreset,
  random: () => number,
): boolean {
  if (preset.suboptimalMoveChance <= 0) return false
  const value = random()
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('The computer random source must return values in [0, 1).')
  }
  return value < preset.suboptimalMoveChance
}
