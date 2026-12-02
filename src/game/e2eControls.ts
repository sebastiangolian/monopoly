import { createGame } from './rules'
import type { DeckName, GameState } from './state'

/**
 * Browser controls are compiled into the dedicated `e2e` Vite mode only.
 * They are not read or exposed by normal development or production builds.
 */
type E2EControls = {
  dice?: number[]
  cardOrder?: Partial<Record<DeckName, number[]>>
}

declare global {
  interface Window {
    __MONOPOLY_E2E__?: E2EControls
  }
}

const E2E_MODE = import.meta.env.MODE === 'e2e'
let diceIndex = 0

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

/** Start a game, optionally applying explicit card-id orders in E2E builds. */
export function createAppGame(names: readonly string[]): GameState {
  diceIndex = 0
  if (!E2E_MODE) return createGame(names)

  let deckIndex = 0
  return createGame(names, {
    shuffle: (items) => {
      const deck: DeckName = deckIndex++ === 0 ? 'chance' : 'communityChest'
      const order = getControls()?.cardOrder?.[deck]
      return isPermutation(order, items.length) ? order.map((index) => items[index]) : [...items]
    },
  })
}

/** Consume two queued test dice; an invalid or exhausted configured queue fails loudly. */
export function rollAppDice(): [number, number] {
  const dice = getControls()?.dice
  const nextDie = () => {
    if (!dice) return 1 + Math.floor(Math.random() * 6)
    const value = dice[diceIndex++]
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 6) {
      throw new Error('The E2E dice sequence is exhausted or contains an invalid value.')
    }
    return value
  }
  return [nextDie(), nextDie()]
}
