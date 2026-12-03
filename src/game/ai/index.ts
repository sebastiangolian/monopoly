import { getEdition } from '../../editions'
import {
  canBuy,
  canPayBail,
  canUseJailCard,
  jailAttemptsLeft,
} from '../rules'
import type { GameState } from '../state'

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

function cashReserve(state: GameState): number {
  return getEdition(state.editionId).economy.startingCash * 0.15
}

function isLateGame(state: GameState): boolean {
  const activePlayers = state.players.filter((player) => !player.bankrupt).length
  const purchasableSpaces = getEdition(state.editionId).spaces.filter(({ space }) =>
    space.type === 'property' || space.type === 'railroad' || space.type === 'utility',
  )
  const ownedCount = purchasableSpaces.filter((_, index) =>
    Object.hasOwn(state.owners, purchasableSpaces[index] ? getEdition(state.editionId).spaces.indexOf(purchasableSpaces[index]) : -1),
  ).length
  return activePlayers <= 2 || (purchasableSpaces.length > 0 && ownedCount / purchasableSpaces.length >= 0.6)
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
    case 'jail':
      if (canUseJailCard(state)) return { type: 'useJailCard' }
      if (
        canPayBail(state) &&
        jailAttemptsLeft(player) === 3 &&
        player.cash >= getEdition(state.editionId).economy.jailBail * 2
      ) {
        return { type: 'payBail' }
      }
      return { type: 'rollForDoubles', dice: rollDice(random) }
    case 'decision': {
      const reserve = cashReserve(state)
      return canBuy(state) && player.cash - purchasePrice(state) >= reserve
        ? { type: 'buy' }
        : { type: 'pass' }
    }
    case 'endTurn':
      return { type: 'endTurn' }
    case 'debt':
    case 'auction':
    case 'trade':
    case 'gameOver':
      throw new Error(`Computer action for phase "${state.phase}" is not handled by the baseline turn chooser.`)
  }
}
