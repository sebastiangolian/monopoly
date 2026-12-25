import { getEdition } from '../../editions'
import {
  calculateRent,
  canBuy,
  canPayBail,
  canUseJailCard,
} from '../rules'
import type { GameState } from '../state'
import { getCashReserve } from './cash-reserve'
import { getDifficultyPreset, shouldMakeSuboptimalMove } from './difficulty'
import { timeToEarn } from './trade-strategy'

/** One domain action selected for the computer-controlled player who must act now. */
export type ComputerAction =
  | { type: 'roll'; dice: readonly [number, number] }
  | { type: 'rollForDoubles'; dice: readonly [number, number] }
  | { type: 'useJailCard' }
  | { type: 'payBail' }
  | { type: 'buy' }
  | { type: 'pass' }
  | { type: 'endTurn' }

/** Injectable source of values in the half-open interval [0, 1). */
export type RandomSource = () => number

function rollDice(random: RandomSource): readonly [number, number] {
  const first = random()
  const second = random()
  if (
    !Number.isFinite(first) ||
    !Number.isFinite(second) ||
    first < 0 ||
    first >= 1 ||
    second < 0 ||
    second >= 1
  ) {
    throw new RangeError('The computer random source must return values in [0, 1).')
  }
  return [Math.floor(first * 6) + 1, Math.floor(second * 6) + 1]
}

/** Late game means two survivors or at least 60% of purchasable spaces owned. */
function isLateGame(state: GameState): boolean {
  const activePlayers = state.players.filter((player) => !player.bankrupt).length
  const spaces = getEdition(state.editionId).spaces
  const purchasableIndexes = spaces.flatMap(({ space }, index) =>
    space.type === 'property' || space.type === 'railroad' || space.type === 'utility' ? [index] : [],
  )
  const ownedCount = purchasableIndexes.filter((index) => state.owners[index] !== undefined).length
  return activePlayers <= 2 ||
    (purchasableIndexes.length > 0 && ownedCount / purchasableIndexes.length >= 0.6)
}

/** What `timeToEarn` says when everybody else moves once more. */
const ONE_ROUND = 0.2

/** By a house rule Jail costs the rents: true when the player's own spaces earn more than those of the richest rival. */
export function losesRentInJail(state: GameState, playerId: number): boolean {
  // Not worth it when somebody has already had their last move: less than a round of rents is left.
  if (!state.houseRules?.includes('noRentInJail') || timeToEarn(state) < ONE_ROUND) return false
  const edition = getEdition(state.editionId)
  const income = new Map<number, number>()
  for (const [index, owner] of Object.entries(state.owners)) {
    income.set(owner, (income.get(owner) ?? 0) + calculateRent(Number(index), state.owners, 7, state.mortgaged, state.buildings, edition))
  }
  const own = income.get(playerId) ?? 0
  return own > 0 && [...income].every(([owner, rent]) => owner === playerId || rent <= own)
}

/**
 * With auctions a computer that passes can still bid for the space. Without them the last space of a
 * colour is gone until the next visit, so only a part of the reserve is kept. Simulated games showed that
 * keeping less cash for every other space makes computers lose.
 */
const LAST_SPACE_RESERVE = 0.25

/** Whether the space under the current player is the last one missing from a colour, the railroads or the utilities. */
export function completesGroup(state: GameState, playerId: number): boolean {
  const spaces = getEdition(state.editionId).spaces.map(({ space }) => space)
  const position = state.players[state.current].position
  const groupOf = (index: number) => {
    const space = spaces[index]
    return space.type === 'property' ? space.group : space.type
  }
  return spaces.every((_, index) => index === position || groupOf(index) !== groupOf(position) || state.owners[index] === playerId)
}

function purchasePrice(state: GameState): number {
  const edition = getEdition(state.editionId)
  const entry = edition.spaces[state.players[state.current].position]
  if (!entry || !('price' in entry.space)) {
    throw new Error('A purchase decision requires a purchasable board space.')
  }
  return edition.pricing.mode === 'custom'
    ? edition.pricing.prices?.[entry.id] ?? entry.space.price
    : entry.space.price
}

/**
 * Select exactly one legal baseline action for the computer player whose turn
 * is currently active. Domain transitions remain in rules.ts; this function
 * only chooses an action and supplies deterministic, injectable dice.
 *
 * Debt, auction and trade responses are driven by later stages and are
 * intentionally not selected here.
 */
export function chooseComputerAction(
  state: GameState,
  playerId: number,
  random: RandomSource,
  difficultyRollAlreadyMade = false,
  forceSuboptimalPurchase = false,
): ComputerAction {
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (!player || player.bankrupt || player.controller !== 'computer') {
    throw new Error(`Player ${playerId} is not an active computer player.`)
  }
  if (state.phase === 'gameOver' || state.players[state.current]?.id !== playerId) {
    throw new Error(`Computer player ${playerId} is not the active turn actor.`)
  }

  switch (state.phase) {
    case 'roll':
      return { type: 'roll', dice: rollDice(random) }
    case 'jail': {
      const bail = getEdition(state.editionId).economy.jailBail
      const reserve = getCashReserve(state, playerId)

      // In the late game, staying in Jail can be safer than moving through
      // heavily owned spaces, so preserve both cash and any held release card.
      if (isLateGame(state) && !losesRentInJail(state, playerId)) {
        return { type: 'rollForDoubles', dice: rollDice(random) }
      }

      // Keep the card when bail is comfortably affordable; use it instead
      // when paying bail would consume the reserve or bail cannot be paid.
      if (canUseJailCard(state) && (!canPayBail(state) || player.cash - bail < reserve)) {
        return { type: 'useJailCard' }
      }
      if (canPayBail(state) && player.cash - bail >= reserve) {
        return { type: 'payBail' }
      }
      if (canUseJailCard(state)) return { type: 'useJailCard' }

      // Otherwise try doubles. The domain rules enforce the three-attempt
      // limit and automatically charge bail after the final failed attempt.
      return { type: 'rollForDoubles', dice: rollDice(random) }
    }
    case 'decision': {
      const reserve = getCashReserve(state, playerId) * getDifficultyPreset(state, playerId).purchaseReserveMultiplier
        * (state.houseRules?.includes('noAuctions') && completesGroup(state, playerId) ? LAST_SPACE_RESERVE : 1)
      const canPurchase = canBuy(state) && player.cash - purchasePrice(state) >= reserve
      return canPurchase && !(difficultyRollAlreadyMade
        ? forceSuboptimalPurchase
        : shouldMakeSuboptimalMove(getDifficultyPreset(state, playerId), random))
        ? { type: 'buy' }
        : { type: 'pass' }
    }
    case 'endTurn':
      return { type: 'endTurn' }
    case 'debt':
    case 'auction':
    case 'trade':
      throw new Error(`Computer action for phase "${state.phase}" is not handled by the baseline turn chooser.`)
  }
}
