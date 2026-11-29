import { SPACES } from '../board/spaces'
import type { BoardSpace } from '../board/types'
import { BASE_RENT, RAILROAD_RENT, UTILITY_MULTIPLIERS } from './rents'
import type { GameState, Player } from './state'

export const STARTING_CASH = 1500
export const GO_SALARY = 200

type Purchasable = Extract<BoardSpace, { type: 'property' | 'railroad' | 'utility' }>

export function isPurchasable(space: BoardSpace): space is Purchasable {
  return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
}

export function createGame(names: readonly string[]): GameState {
  return {
    players: names.map((name, id) => ({ id, name, cash: STARTING_CASH, position: 0 })),
    current: 0,
    phase: 'roll',
    owners: {},
    debts: [],
    dice: null,
    message: `${names[0]} to roll.`,
  }
}

export function ownedBy(owners: GameState['owners'], playerId: number): number[] {
  return Object.keys(owners)
    .map(Number)
    .filter((i) => owners[i] === playerId)
    .sort((a, b) => a - b)
}

/** Rent for landing on `index`, owned by `ownerId`. Pure; `diceTotal` is used for utilities. */
export function calculateRent(
  index: number,
  owners: GameState['owners'],
  diceTotal: number,
): number {
  const space = SPACES[index]
  const ownerId = owners[index]
  if (ownerId === undefined) return 0
  const sameOwner = (s: BoardSpace, i: number) => s.type === space.type && owners[i] === ownerId

  switch (space.type) {
    case 'property': {
      const base = BASE_RENT[space.name] ?? 0
      const group = SPACES.filter((s) => s.type === 'property' && s.group === space.group)
      const complete = group.every((s) => owners[SPACES.indexOf(s)] === ownerId)
      return complete ? base * 2 : base
    }
    case 'railroad': {
      const count = SPACES.filter(sameOwner).length
      return RAILROAD_RENT[count - 1]
    }
    case 'utility': {
      const count = SPACES.filter(sameOwner).length
      return diceTotal * UTILITY_MULTIPLIERS[count - 1]
    }
    default:
      return 0
  }
}

function updatePlayer(state: GameState, id: number, patch: Partial<Player>): Player[] {
  return state.players.map((p) => (p.id === id ? { ...p, ...patch } : p))
}

/** Roll and move the active player; resolves rent or opens a buy decision. */
export function rollAndMove(state: GameState, dice: readonly [number, number]): GameState {
  if (state.phase !== 'roll') return state
  if (dice.length !== 2 || dice.some((die) => !Number.isInteger(die) || die < 1 || die > 6)) {
    throw new RangeError('Each die must be an integer between 1 and 6.')
  }
  const total = dice[0] + dice[1]
  const player = state.players[state.current]
  const raw = player.position + total
  const position = raw % SPACES.length
  const salary = raw >= SPACES.length ? GO_SALARY : 0
  let next: GameState = {
    ...state,
    dice,
    players: updatePlayer(state, player.id, { position, cash: player.cash + salary }),
    phase: 'endTurn',
  }
  const space = SPACES[position]
  const landed = `${player.name} rolled ${total} and landed on ${space.name}.`
  const ownerId = next.owners[position]

  if (isPurchasable(space) && ownerId === undefined) {
    return { ...next, phase: 'decision', message: `${landed} Buy it for $${space.price}?` }
  }
  if (isPurchasable(space) && ownerId !== player.id) {
    next = payRent(next, player.id, ownerId, calculateRent(position, next.owners, total))
    return { ...next, message: `${landed} ${next.message}` }
  }
  return { ...next, message: landed }
}

/** Moves up to `amount` from debtor to creditor; the shortfall is recorded as a debt. */
export function payRent(
  state: GameState,
  debtorId: number,
  creditorId: number,
  amount: number,
): GameState {
  const debtor = state.players.find((p) => p.id === debtorId)!
  const creditor = state.players.find((p) => p.id === creditorId)!
  const paid = Math.min(debtor.cash, amount)
  const unpaid = amount - paid
  const players = state.players.map((p) => {
    if (p.id === debtorId) return { ...p, cash: p.cash - paid }
    if (p.id === creditorId) return { ...p, cash: p.cash + paid }
    return p
  })
  const debts = unpaid > 0 ? [...state.debts, { debtorId, creditorId, amount: unpaid }] : state.debts
  const message =
    unpaid > 0
      ? `${debtor.name} owes ${creditor.name} $${amount} rent but could pay only $${paid} ($${unpaid} unpaid).`
      : `${debtor.name} pays ${creditor.name} $${amount} rent.`
  return { ...state, players, debts, message }
}

export function canBuy(state: GameState): boolean {
  if (state.phase !== 'decision') return false
  const player = state.players[state.current]
  const space = SPACES[player.position]
  return isPurchasable(space) && state.owners[player.position] === undefined && player.cash >= space.price
}

export function buy(state: GameState): GameState {
  if (!canBuy(state)) return state
  const player = state.players[state.current]
  const space = SPACES[player.position] as Purchasable
  return {
    ...state,
    players: updatePlayer(state, player.id, { cash: player.cash - space.price }),
    owners: { ...state.owners, [player.position]: player.id },
    phase: 'endTurn',
    message: `${player.name} bought ${space.name} for $${space.price}.`,
  }
}

export function pass(state: GameState): GameState {
  if (state.phase !== 'decision') return state
  const player = state.players[state.current]
  return {
    ...state,
    phase: 'endTurn',
    message: `${player.name} passed on ${SPACES[player.position].name}.`,
  }
}

export function endTurn(state: GameState): GameState {
  if (state.phase !== 'endTurn') return state
  const current = (state.current + 1) % state.players.length
  return {
    ...state,
    current,
    phase: 'roll',
    dice: null,
    message: `${state.players[current].name} to roll.`,
  }
}
