import type { HouseRule } from './houseRules'
import { getEdition, DEFAULT_EDITION_ID } from '../editions'
import { createGame, rollForStart } from './rules'
import type { ComputerDifficulty, DeckName, GameState, PlayerController, PropertyDevelopment } from './state'

/**
 * Browser controls are compiled into the dedicated `e2e` Vite mode only.
 * They are not read or exposed by normal development or production builds.
 */
type E2EControls = {
  dice?: number[]
  cardOrder?: Partial<Record<DeckName, number[]>>
  ownedProperties?: number[]
  /** Test-only ownership map: board index -> player id. */
  propertyOwners?: Record<number, number>
  /** Exact starting balances for deterministic debt/bankruptcy scenarios. */
  playerCash?: number[]
  buildings?: Record<number, PropertyDevelopment>
  mortgagedProperties?: number[]
  /** Test-only starting board positions, indexed by player order. */
  playerPositions?: number[]
  /** Test-only round to start in, to reach a round limit quickly. */
  round?: number
  /** Test-only winner of the roll for the first turn; without it the first seat begins. */
  opening?: { seat: number; total: number }
}

declare global {
  interface Window {
    __MONOPOLY_E2E__?: E2EControls
  }
}

const E2E_MODE = import.meta.env.MODE === 'e2e'
let diceIndex = 0

/** A fresh unsigned 32-bit seed, so every new game shuffles its decks differently. */
export function randomSeed(random: () => number = Math.random): number {
  return Math.floor(random() * 0x100000000) >>> 0
}

function getControls(): E2EControls | undefined {
  return E2E_MODE ? window.__MONOPOLY_E2E__ : undefined
}

function isPermutation(order: readonly number[] | undefined, length: number): order is number[] {
  return Boolean(
    order &&
    order.length === length &&
    order.every((value) => Number.isInteger(value) && value >= 0 && value < length) &&
    new Set(order).size === length,
  )
}

/** Start a game, optionally applying deterministic E2E-only deck and ownership fixtures. */
export function createAppGame(names: readonly string[], editionId = DEFAULT_EDITION_ID, controllers?: readonly PlayerController[], difficulties?: readonly (ComputerDifficulty | null)[], roundLimit: number | null = null, pieces?: readonly number[], houseRules?: readonly HouseRule[], headStart?: readonly number[], timeLimit: number | null = null): GameState {
  diceIndex = 0
  if (!E2E_MODE) {
    const game = createGame(names, { editionId, seed: randomSeed(), roundLimit, timeLimit, pieces, houseRules, headStart, opening: rollForStart(names.length, () => 1 + Math.floor(Math.random() * 6)) })
    return controllers ? { ...game, players: game.players.map((player, index) => ({ ...player, controller: controllers[index] ?? 'human', difficulty: controllers[index] === 'computer' ? difficulties?.[index] ?? 'normal' : null })) } : game
  }

  let deckIndex = 0
  const edition = getEdition(editionId)
  const game = createGame(names, {
    editionId,
    roundLimit,
    timeLimit,
    pieces,
    houseRules,
    headStart,
    opening: getControls()?.opening,
    shuffle: (items) => {
      const deck: DeckName = deckIndex++ === 0 ? 'chance' : 'communityChest'
      const order = getControls()?.cardOrder?.[deck]
      return isPermutation(order, items.length) ? order.map((index) => items[index]) : [...items]
    },
  })
  const controls = getControls()
  const configuredGame = controllers ? { ...game, players: game.players.map((player, index) => ({ ...player, controller: controllers[index] ?? 'human' })) } : game
  const ownedProperties = [...new Set(controls?.ownedProperties ?? [])]
    .filter((index) => Number.isInteger(index) && index >= 0 && index < edition.spaces.length &&
      ['property', 'railroad', 'utility'].includes(edition.spaces[index].space.type))
  const owners: Record<number, number> = { ...configuredGame.owners }
  let purchaseCost = 0
  for (const index of ownedProperties) {
    owners[index] = configuredGame.players[0].id
    const space = edition.spaces[index].space
    if ('price' in space) purchaseCost += space.price
  }
  for (const [rawIndex, playerId] of Object.entries(controls?.propertyOwners ?? {})) {
    const index = Number(rawIndex)
    if (Number.isInteger(index) && index >= 0 && index < edition.spaces.length &&
      configuredGame.players.some((player) => player.id === playerId) &&
      ['property', 'railroad', 'utility'].includes(edition.spaces[index].space.type)) {
      owners[index] = playerId
    }
  }
  const hasCashFixture = controls?.playerCash?.length === configuredGame.players.length &&
    controls.playerCash.every((cash) => Number.isSafeInteger(cash) && cash >= 0)
  return {
    ...configuredGame,
    round: controls?.round ?? configuredGame.round,
    owners,
    buildings: controls?.buildings ?? configuredGame.buildings,
    mortgaged: controls?.mortgagedProperties ?? configuredGame.mortgaged,
    players: configuredGame.players.map((player, index) => ({
      ...player,
      position: controls?.playerPositions?.[index] !== undefined && Number.isInteger(controls.playerPositions[index]) && controls.playerPositions[index] >= 0 && controls.playerPositions[index] < edition.spaces.length ? controls.playerPositions[index] : player.position,
      difficulty: controllers?.[index] === 'computer' ? difficulties?.[index] ?? 'normal' : null,
      cash: hasCashFixture
        ? controls!.playerCash![index]
        : player.cash - (index === 0 ? purchaseCost : 0),
    })),
  }
}

function nextAppDie(): number {
  const dice = getControls()?.dice
  if (!dice) return 1 + Math.floor(Math.random() * 6)
  const value = dice[diceIndex++]
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 6) {
    throw new Error('The E2E dice sequence is exhausted or contains an invalid value.')
  }
  return value
}

/** Consume two queued test dice for a human-controlled roll. */
export function rollAppDice(): [number, number] {
  return [nextAppDie(), nextAppDie()]
}

/** Adapt the same deterministic die queue to the AI's [0, 1) random source. */
export function rollAppRandom(): number {
  return (nextAppDie() - 0.5) / 6
}
