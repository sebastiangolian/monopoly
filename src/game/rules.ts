import { SPACES } from '../board/spaces'
import type { BoardSpace } from '../board/types'
import { BASE_RENT, RAILROAD_RENT, UTILITY_MULTIPLIERS } from './rents'
import { CARDS, shuffledWithSeed, type Card } from './cards'
import type { DeckName, GameState, Player } from './state'

export const STARTING_CASH = 1500
export const GO_SALARY = 200
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4
export const PLAYER_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835'] as const
/** Board index of the Jail / Just Visiting corner. */
export const JAIL_POSITION = SPACES.findIndex((s) => s.type === 'corner' && s.kind === 'jail')
const GO_TO_JAIL_POSITION = SPACES.findIndex((s) => s.type === 'corner' && s.kind === 'goToJail')
const JAIL_AFTER_DOUBLES = 3
export const JAIL_BAIL = 50
export const MAX_JAIL_ATTEMPTS = 3

type Purchasable = Extract<BoardSpace, { type: 'property' | 'railroad' | 'utility' }>

export function isPurchasable(space: BoardSpace): space is Purchasable {
  return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
}

const DECK_LABELS: Record<DeckName, string> = { chance: 'Chance', communityChest: 'Community Chest' }

/** Reorders card ids when a game starts; inject a seeded/identity function for deterministic decks. */
export type Shuffle = <T>(items: readonly T[]) => T[]

export function createGame(
  names: readonly string[],
  options: { seed?: number; shuffle?: Shuffle } = {},
): GameState {
  const seed = options.seed ?? 0x6d2b79f5
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) {
    throw new RangeError(`A game needs ${MIN_PLAYERS}–${MAX_PLAYERS} players.`)
  }
  const players = names.map((name, id) => ({
    id,
    name: name.trim() || `Player ${id + 1}`,
    cash: STARTING_CASH,
    position: 0,
    color: PLAYER_COLORS[id],
    inJail: false,
    jailAttempts: 0,
    jailFreeCards: [],
  }))
  const cardIds = { chance: CARDS.chance.map((_, i) => i), communityChest: CARDS.communityChest.map((_, i) => i) }
  const chance = options.shuffle
    ? { items: options.shuffle(cardIds.chance), seed }
    : shuffledWithSeed(cardIds.chance, seed)
  const communityChest = options.shuffle
    ? { items: options.shuffle(cardIds.communityChest), seed: chance.seed }
    : shuffledWithSeed(cardIds.communityChest, chance.seed)
  return {
    players,
    current: 0,
    phase: 'roll',
    owners: {},
    debts: [],
    decks: {
      chance: { draw: chance.items, discard: [] },
      communityChest: { draw: communityChest.items, discard: [] },
    },
    randomState: communityChest.seed,
    lastCard: null,
    dice: null,
    doublesCount: 0,
    message: `${players[0].name} to roll.`,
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

/**
 * Ends the landing action: after doubles the same player rolls again,
 * otherwise the turn waits for `endTurn`.
 */
function settle(state: GameState): GameState {
  const player = state.players[state.current]
  // doublesCount is only non-zero after a doubles roll that grants another roll
  // (it stays 0 for doubles rolled to leave Jail).
  if (state.doublesCount === 0 || player.inJail) return { ...state, phase: 'endTurn' }
  return { ...state, phase: 'roll', message: `${state.message} Doubles — ${player.name} rolls again.` }
}

function sendToJail(state: GameState, playerId: number): GameState {
  return { ...state, players: updatePlayer(state, playerId, { position: JAIL_POSITION, inJail: true, jailAttempts: 0 }) }
}

function assertDice(dice: readonly [number, number]) {
  if (dice.length !== 2 || dice.some((die) => !Number.isInteger(die) || die < 1 || die > 6)) {
    throw new RangeError('Each die must be an integer between 1 and 6.')
  }
}

/** Roll and move the active player; resolves rent or opens a buy decision. */
export function rollAndMove(state: GameState, dice: readonly [number, number]): GameState {
  if (state.phase !== 'roll') return state
  assertDice(dice)
  const doublesCount = dice[0] === dice[1] ? state.doublesCount + 1 : 0
  const player = state.players[state.current]

  if (doublesCount >= JAIL_AFTER_DOUBLES) {
    return {
      ...sendToJail({ ...state, dice, doublesCount }, player.id),
      phase: 'endTurn',
      message: `${player.name} rolled doubles three times in a row and goes to Jail.`,
    }
  }

  return moveActivePlayer(state, dice, doublesCount)
}

/** Moves the active player by the dice total and resolves the landing space. */
function moveActivePlayer(
  state: GameState,
  dice: readonly [number, number],
  doublesCount: number,
): GameState {
  const player = state.players[state.current]
  const total = dice[0] + dice[1]
  const raw = player.position + total
  const position = raw % SPACES.length
  const salary = raw >= SPACES.length ? GO_SALARY : 0
  const next: GameState = {
    ...state,
    dice,
    doublesCount,
    lastCard: null,
    players: updatePlayer(state, player.id, {
      position,
      cash: player.cash + salary,
      inJail: false,
      jailAttempts: 0,
    }),
    phase: 'endTurn',
  }
  return landOn(next, `${player.name} rolled ${total} and landed on ${SPACES[position].name}.`)
}

/** How rent is worked out when a card sends the player to a railroad or utility. */
type RentRule = 'normal' | 'doubleRailroad' | 'tenTimesDice'

/**
 * Shared landing logic for dice and card movement: the active player is already on their new
 * space (salary already paid). Resolves Go To Jail, card draws, rent, or opens a buy decision.
 */
function assertNever(value: never): never {
  throw new Error(`Unhandled board space: ${JSON.stringify(value)}`)
}

/** Shared landing logic for dice and card movement: salary is already paid before this runs. */
function landOn(state: GameState, landed: string, rule: RentRule = 'normal'): GameState {
  const player = state.players[state.current]
  const position = player.position
  const space = SPACES[position]
  const ownerId = state.owners[position]
  const diceTotal = state.dice ? state.dice[0] + state.dice[1] : 0

  switch (space.type) {
    case 'corner':
      switch (space.kind) {
        case 'go':
          return settle({ ...state, message: landed })
        case 'jail':
          return settle({ ...state, message: landed })
        case 'freeParking':
          return settle({ ...state, message: landed })
        case 'goToJail':
          return { ...sendToJail(state, player.id), message: `${landed} ${player.name} goes to Jail.` }
        default:
          return assertNever(space.kind)
      }
    case 'card':
      return drawCard(state, space.deck, landed)
    case 'tax': {
      const fee = Math.min(player.cash, space.amount)
      const unpaid = space.amount - fee
      const debts =
        unpaid > 0 ? [...state.debts, { debtorId: player.id, creditorId: null, amount: unpaid }] : state.debts
      const outcome =
        unpaid > 0
          ? `${player.name} owes ${space.amount} tax but can pay only ${fee} (${unpaid} unpaid).`
          : `${player.name} pays ${space.amount} tax.`
      return settle({
        ...state,
        debts,
        players: updatePlayer(state, player.id, { cash: player.cash - fee }),
        message: `${landed} ${outcome}`,
      })
    }
    case 'property':
    case 'railroad':
    case 'utility':
      if (ownerId === undefined) {
        return { ...state, phase: 'decision', message: `${landed} Buy it for $${space.price}?` }
      }
      if (ownerId !== player.id) {
        let rent = calculateRent(position, state.owners, diceTotal)
        if (rule === 'doubleRailroad') rent *= 2
        if (rule === 'tenTimesDice') rent = diceTotal * 10
        const paid = payRent(state, player.id, ownerId, rent)
        return settle({ ...paid, message: `${landed} ${paid.message}` })
      }
      return settle({ ...state, message: landed })
    default:
      return assertNever(space)
  }
}

/** Draws the top card of `deckName` for the active player and applies it. */
function drawCard(state: GameState, deckName: DeckName, landed: string): GameState {
  let { draw, discard } = state.decks[deckName]
  let randomState = state.randomState
  if (draw.length === 0) {
    // Reshuffle used cards before recycling them. Held Jail cards are in neither pile.
    const reshuffled = shuffledWithSeed(discard, randomState)
    draw = reshuffled.items
    randomState = reshuffled.seed
    discard = []
  }
  if (draw.length === 0) {
    return settle({ ...state, message: `${landed} The ${DECK_LABELS[deckName]} deck is empty.` })
  }
  const [id, ...rest] = draw
  const card = CARDS[deckName][id]
  const keep = card.effect.type === 'jailFree'
  const withDeck: GameState = {
    ...state,
    randomState,
    decks: {
      ...state.decks,
      [deckName]: { draw: rest, discard: keep ? discard : [...discard, id] },
    },
  }
  return applyCard(withDeck, deckName, card, `${landed} Drew ${DECK_LABELS[deckName]}: "${card.text}"`)
}

function applyCard(state: GameState, deck: DeckName, card: Card, intro: string): GameState {
  const player = state.players[state.current]
  const effect = card.effect
  const finish = (next: GameState, outcome: string): GameState => ({
    ...next,
    lastCard: { deck, text: card.text, outcome },
    message: `${intro} ${outcome}`,
  })
  /** Moves the player to `target`, paying GO salary when `forward` and the move wraps past GO. */
  const moveTo = (target: number, forward: boolean, rule: RentRule): GameState => {
    const salary = forward && target < player.position ? GO_SALARY : 0
    const outcome = `${player.name} moves to ${SPACES[target].name}${salary ? ` and collects $${salary} for passing GO` : ''}.`
    const moved: GameState = {
      ...state,
      players: updatePlayer(state, player.id, { position: target, cash: player.cash + salary }),
      phase: 'endTurn',
      lastCard: { deck, text: card.text, outcome },
    }
    return landOn(moved, `${intro} ${outcome}`, rule)
  }

  switch (effect.type) {
    case 'collect':
      return settle(
        finish(
          { ...state, players: updatePlayer(state, player.id, { cash: player.cash + effect.amount }) },
          `${player.name} collects $${effect.amount}.`,
        ),
      )
    case 'pay': {
      const fee = Math.min(player.cash, effect.amount)
      const unpaid = effect.amount - fee
      const debts =
        unpaid > 0 ? [...state.debts, { debtorId: player.id, creditorId: null, amount: unpaid }] : state.debts
      const outcome =
        unpaid > 0
          ? `${player.name} owes $${effect.amount} but can pay only $${fee} ($${unpaid} unpaid).`
          : `${player.name} pays $${effect.amount}.`
      return settle(finish({ ...state, debts, players: updatePlayer(state, player.id, { cash: player.cash - fee }) }, outcome))
    }
    case 'collectFromEach':
    case 'payEach': {
      const collecting = effect.type === 'collectFromEach'
      let next = state
      for (const other of state.players.filter((p) => p.id !== player.id)) {
        next = collecting
          ? transferMoney(next, other.id, player.id, effect.amount)
          : transferMoney(next, player.id, other.id, effect.amount)
      }
      const outcome = collecting
        ? `${player.name} collects $${effect.amount} from each other player.`
        : `${player.name} pays $${effect.amount} to each other player.`
      const shortfalls = next.debts.slice(state.debts.length)
      const details = shortfalls.map((debt) => {
        const debtor = state.players.find((p) => p.id === debt.debtorId)!
        const creditor = state.players.find((p) => p.id === debt.creditorId)!
        return `${debtor.name} could not pay $${debt.amount} to ${creditor.name}.`
      })
      return settle(finish(next, [outcome, ...details].join(' ')))
    }
    case 'moveTo':
      return moveTo(SPACES.findIndex((s) => s.name === effect.space), true, 'normal')
    case 'nearest':
      return moveTo(
        nearestSpace(player.position, effect.kind),
        true,
        effect.kind === 'railroad' ? 'doubleRailroad' : 'tenTimesDice',
      )
    case 'moveBack':
      return moveTo((player.position - effect.spaces + SPACES.length) % SPACES.length, false, 'normal')
    case 'goToJail':
      return finish({ ...sendToJail(state, player.id), phase: 'endTurn' }, `${player.name} goes directly to Jail.`)
    case 'jailFree':
      return settle(
        finish(
          { ...state, players: updatePlayer(state, player.id, { jailFreeCards: [...player.jailFreeCards, deck] }) },
          `${player.name} keeps the card.`,
        ),
      )
  }
}

/** Index of the next railroad/utility strictly ahead of `from` (wrapping around the board). */
function nearestSpace(from: number, kind: 'railroad' | 'utility'): number {
  for (let step = 1; step <= SPACES.length; step++) {
    const index = (from + step) % SPACES.length
    if (SPACES[index].type === kind) return index
  }
  throw new Error(`No ${kind} on the board.`)
}

/** True when the jailed active player holds a Get Out of Jail Free card. */
export function canUseJailCard(state: GameState): boolean {
  return state.phase === 'jail' && state.players[state.current].jailFreeCards.length > 0
}

/** Use a held Get Out of Jail Free card: the player is released and the card returns to its deck. */
export function useJailCard(state: GameState): GameState {
  if (!canUseJailCard(state)) return state
  const player = state.players[state.current]
  const [deckName, ...held] = player.jailFreeCards
  const jailFreeId = CARDS[deckName].findIndex((c) => c.effect.type === 'jailFree')
  const deck = state.decks[deckName]
  return {
    ...state,
    players: updatePlayer(state, player.id, { inJail: false, jailAttempts: 0, jailFreeCards: held }),
    decks: { ...state.decks, [deckName]: { ...deck, discard: [...deck.discard, jailFreeId] } },
    phase: 'roll',
    dice: null,
    doublesCount: 0,
    message: `${player.name} uses a Get Out of Jail Free card and is released. Roll to move.`,
  }
}

/** Bail is affordable only with enough cash; bankruptcy is out of scope. */
export function canPayBail(state: GameState): boolean {
  return state.phase === 'jail' && state.players[state.current].cash >= JAIL_BAIL
}

/** Pay bail at the start of a Jail turn: release the player, who then rolls normally. */
export function payBail(state: GameState): GameState {
  if (!canPayBail(state)) return state
  const player = state.players[state.current]
  return {
    ...state,
    players: updatePlayer(state, player.id, {
      cash: player.cash - JAIL_BAIL,
      inJail: false,
      jailAttempts: 0,
    }),
    phase: 'roll',
    dice: null,
    doublesCount: 0,
    message: `${player.name} pays $${JAIL_BAIL} bail and is released. Roll to move.`,
  }
}

/** Doubles attempts the player still has in the current Jail stay. */
export function jailAttemptsLeft(player: Player): number {
  return MAX_JAIL_ATTEMPTS - player.jailAttempts
}

/**
 * Attempt to roll doubles out of Jail. Doubles release and move the player without an extra roll;
 * a miss ends the turn, except the third miss which charges bail and moves by the roll.
 */
export function rollForDoubles(state: GameState, dice: readonly [number, number]): GameState {
  if (state.phase !== 'jail') return state
  assertDice(dice)
  const player = state.players[state.current]

  if (dice[0] === dice[1]) {
    const moved = moveActivePlayer(state, dice, 0)
    return { ...moved, message: `${player.name} rolled doubles and leaves Jail. ${moved.message}` }
  }
  const attempts = player.jailAttempts + 1
  if (attempts < MAX_JAIL_ATTEMPTS) {
    return {
      ...state,
      dice,
      players: updatePlayer(state, player.id, { jailAttempts: attempts }),
      phase: 'endTurn',
      message: `${player.name} failed to roll doubles (attempt ${attempts} of ${MAX_JAIL_ATTEMPTS}) and stays in Jail.`,
    }
  }
  // Third failure: bail is charged automatically (as much as the player can pay).
  const fee = Math.min(player.cash, JAIL_BAIL)
  const charged: GameState = {
    ...state,
    players: updatePlayer(state, player.id, { cash: player.cash - fee }),
  }
  const moved = moveActivePlayer(charged, dice, 0)
  return { ...moved, message: `${player.name} failed a third time and pays $${fee} bail. ${moved.message}` }
}

/** Transfers up to `amount` between players; any shortfall remains a recorded debt. */
export function transferMoney(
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
      ? `${debtor.name} owes ${creditor.name} $${amount} but could pay only $${paid} ($${unpaid} unpaid).`
      : `${debtor.name} pays ${creditor.name} $${amount}.`
  return { ...state, players, debts, message }
}

/** Charges rent and preserves rent-specific wording for the transfer. */
export function payRent(
  state: GameState,
  debtorId: number,
  creditorId: number,
  amount: number,
): GameState {
  const next = transferMoney(state, debtorId, creditorId, amount)
  const debtor = state.players.find((p) => p.id === debtorId)!
  const creditor = state.players.find((p) => p.id === creditorId)!
  const paid = Math.min(debtor.cash, amount)
  const unpaid = amount - paid
  const message =
    unpaid > 0
      ? `${debtor.name} owes ${creditor.name} $${amount} rent but could pay only $${paid} ($${unpaid} unpaid).`
      : `${debtor.name} pays ${creditor.name} $${amount} rent.`
  return { ...next, message }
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
  return settle({
    ...state,
    players: updatePlayer(state, player.id, { cash: player.cash - space.price }),
    owners: { ...state.owners, [player.position]: player.id },
    message: `${player.name} bought ${space.name} for $${space.price}.`,
  })
}

export function pass(state: GameState): GameState {
  if (state.phase !== 'decision') return state
  const player = state.players[state.current]
  return settle({
    ...state,
    message: `${player.name} passed on ${SPACES[player.position].name}.`,
  })
}

export function endTurn(state: GameState): GameState {
  if (state.phase !== 'endTurn') return state
  const current = (state.current + 1) % state.players.length
  const next = state.players[current]
  return {
    ...state,
    current,
    phase: next.inJail ? 'jail' : 'roll',
    dice: null,
    lastCard: null,
    doublesCount: 0,
    message: next.inJail
      ? `${next.name} is in Jail: pay $${JAIL_BAIL} bail or try to roll doubles.`
      : `${next.name} to roll.`,
  }
}
