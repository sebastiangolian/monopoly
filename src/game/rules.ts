import { getHeadStart } from './headStart'
import { DEALT_SPACES, type HouseRule } from './houseRules'
import type { BoardSpace } from '../board/types'
import { shuffledWithSeed } from './cards'
import { CLASSIC_RAILROAD_RENTS, CLASSIC_UTILITY_MULTIPLIERS, HOUSE_COST_BY_GROUP, PROPERTY_RENT } from './rents'
import { DEFAULT_EDITION, DEFAULT_EDITION_ID, getEdition } from '../editions'
import type { Edition, EditionCard } from '../editions/types'
import type { GameEvent, GameEventPayload } from './events'
import { playersAfterActiveInTurnOrder, type DeckName, type FinalStanding, type GameState, type Phase, type Player, type TradeAssets, type TradeResumePhase, getTradeOfferKey } from './state'

export const STARTING_CASH = DEFAULT_EDITION.economy.startingCash
export const GO_SALARY = DEFAULT_EDITION.economy.goSalary
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const MAX_HOUSES = 32
export const MAX_HOTELS = 12
/** Game lengths offered on the new game screen, in rounds; null plays until one player is left. */
export const ROUND_LIMITS = [null, 10, 20, 30] as const
export type RoundLimit = (typeof ROUND_LIMITS)[number]
export const PLAYER_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00'] as const
/** Board index of the Jail / Just Visiting corner. */
export const JAIL_POSITION = DEFAULT_EDITION.spaces.findIndex((s) => s.space.type === 'corner' && s.space.kind === 'jail')
const JAIL_AFTER_DOUBLES = 3
export const JAIL_BAIL = DEFAULT_EDITION.economy.jailBail
export const MAX_JAIL_ATTEMPTS = 3

type Purchasable = Extract<BoardSpace, { type: 'property' | 'railroad' | 'utility' }>

export function isPurchasable(space: BoardSpace): space is Purchasable {
  return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
}

const DECK_LABELS: Record<DeckName, string> = { chance: 'Chance', communityChest: 'Community Chest' }

/** Reorders card ids when a game starts; inject a seeded/identity function for deterministic decks. */
export type Shuffle = <T>(items: readonly T[]) => T[]

/** The seat that rolled the highest before the game, and its total. */
export type OpeningRoll = { seat: number; total: number }

/** Everyone rolls two dice; those who tie for the highest roll again until one is left. */
export function rollForStart(players: number, rollDie: () => number): OpeningRoll {
  let seats = Array.from({ length: players }, (_, seat) => seat)
  for (;;) {
    const totals = seats.map(() => rollDie() + rollDie())
    const total = Math.max(...totals)
    seats = seats.filter((_, index) => totals[index] === total)
    if (seats.length === 1) return { seat: seats[0], total }
  }
}

export function createGame(
  names: readonly string[],
  options: { seed?: number; shuffle?: Shuffle; editionId?: string; roundLimit?: number | null; /** Minutes. */ timeLimit?: number | null; opening?: OpeningRoll; pieces?: readonly number[]; houseRules?: readonly HouseRule[]; /** Seats that get more cash than the others. */ headStart?: readonly number[] } = {},
): GameState {
  const edition = getEdition(options.editionId ?? DEFAULT_EDITION_ID)
  const seed = options.seed ?? 0x6d2b79f5
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) {
    throw new RangeError(`A game needs ${MIN_PLAYERS}–${MAX_PLAYERS} players.`)
  }
  const players = names.map((name, id) => ({
    id,
    controller: 'human' as const,
    difficulty: null,
    name: name.trim() || `Player ${id + 1}`,
    cash: edition.economy.startingCash + (options.headStart?.includes(id) ? getHeadStart(edition) : 0),
    position: 0,
    color: PLAYER_COLORS[id],
    ...(options.pieces ? { piece: options.pieces[id] } : {}),
    inJail: false,
    jailAttempts: 0,
    bankrupt: false,
    jailFreeCards: [],
  }))
  const first = options.opening?.seat ?? 0
  if (!players[first]) throw new RangeError('The first player has no seat in this game.')
  const cardIds = { chance: edition.decks.chance.map((_, i) => i), communityChest: edition.decks.communityChest.map((_, i) => i) }
  const chance = options.shuffle
    ? { items: options.shuffle(cardIds.chance), seed }
    : shuffledWithSeed(cardIds.chance, seed)
  const communityChest = options.shuffle
    ? { items: options.shuffle(cardIds.communityChest), seed: chance.seed }
    : shuffledWithSeed(cardIds.communityChest, chance.seed)
  const started = recordEvent({
    editionId: edition.id,
    players,
    events: [],
    bankruptcyOrder: [],
    bankruptcySummary: null,
    round: 1,
    roundLimit: options.roundLimit ?? null,
    ...(options.timeLimit ? { timeLimit: options.timeLimit } : {}),
    ...(options.houseRules?.length ? { houseRules: [...options.houseRules] } : {}),
    worthHistory: [players.map(({ cash }) => cash)],
    winnerId: null,
    auction: null,
    bankAuctionQueue: null,
    trade: null,
    computerTradeTracking: { turnPlayerId: players[first].id, proposalsThisTurn: 0, rejectedOffers: [] },
    current: first,
    firstPlayer: first,
    phase: 'roll',
    owners: {},
    buildings: {},
    mortgaged: [],
    debt: null,
    debtResumePhase: null,
    pendingPayments: [],
    debtContinuation: null,
    decks: {
      chance: { draw: chance.items, discard: [] },
      communityChest: { draw: communityChest.items, discard: [] },
    },
    randomState: communityChest.seed,
    lastCard: null,
    dice: null,
    doublesCount: 0,
    message: `${players[first].name} to roll.`,
  }, {
    type: 'gameStarted',
    playerIds: players.map((player) => player.id),
    ...(options.opening ? { opening: { playerId: players[first].id, total: options.opening.total } } : {}),
    ...(options.headStart?.length ? { headStart: [...options.headStart] } : {}),
  }, null)
  return hasRule(started, 'dealtSpaces') ? dealSpaces(started, options.shuffle) : started
}

/** Gives everyone the same number of spaces for free, in turns. Nobody starts with a whole colour, all railroads or both utilities. */
function dealSpaces(state: GameState, shuffle?: Shuffle): GameState {
  const spaces = getSpaces(state)
  const groupOf = (index: number) => {
    const space = spaces[index]
    return space.type === 'property' ? space.group : space.type
  }
  const all = spaces.flatMap((space, index) => isPurchasable(space) ? [index] : [])
  const deck = shuffle ? { items: shuffle(all), seed: state.randomState } : shuffledWithSeed(all, state.randomState)
  const left = [...deck.items]
  const owners: Record<number, number> = {}
  for (let deal = 0; deal < DEALT_SPACES; deal++) {
    for (const { id } of state.players) {
      const completes = (index: number) => all.every((other) => groupOf(other) !== groupOf(index) || other === index || owners[other] === id)
      const [index] = left.splice(left.findIndex((candidate) => !completes(candidate)), 1)
      owners[index] = id
    }
  }
  const dealt = state.players.reduce((next, { id }) =>
    recordEvent(next, { type: 'propertiesDealt', propertyIndices: ownedBy(owners, id) }, id), { ...state, owners, randomState: deck.seed })
  return { ...dealt, worthHistory: [dealt.players.map(({ id }) => calculateNetWorth(dealt, id))] }
}

/**
 * Value of everything a player owns except cash: the printed price of each space
 * (its mortgage value while mortgaged) plus what its buildings cost to build.
 */
export function calculatePropertyValue(state: GameState, playerId: number): number {
  const spaces = getSpaces(state)
  return ownedBy(state.owners, playerId).reduce((total, index) => {
    const space = spaces[index]
    if (!isPurchasable(space)) return total
    const landValue = state.mortgaged.includes(index) ? mortgageValueFor(state, space, index) : space.price
    const development = state.buildings[index]
    // A hotel replaces four houses, so it cost five building steps.
    const buildingSteps = development === 'hotel' ? 5 : development ?? 0
    const buildingValue = space.type === 'property' ? buildingSteps * getHouseCost(state, space.group) : 0
    return total + landValue + buildingValue
  }, 0)
}

/** Cash plus the value of owned spaces and buildings. */
export function calculateNetWorth(state: GameState, playerId: number): number {
  const player = state.players.find((candidate) => candidate.id === playerId)
  return player ? player.cash + calculatePropertyValue(state, playerId) : 0
}

/** Players still in the game, richest first. Ties go to more cash, then to the earlier seat. */
function rankByNetWorth(state: GameState): Player[] {
  return state.players
    .filter((player) => !player.bankrupt)
    .map((player) => ({ player, worth: calculateNetWorth(state, player.id) }))
    .sort((a, b) => b.worth - a.worth || b.player.cash - a.player.cash || a.player.id - b.player.id)
    .map(({ player }) => player)
}

/**
 * Calculate deterministic final standings. The winner is always first, then the
 * other players still in the game when the round limit ended it, by net worth;
 * eliminated players follow in reverse elimination order (most recently bankrupt first).
 * Net worth is remaining cash plus the value of owned spaces and buildings.
 */
export function calculateFinalStandings(state: GameState): FinalStanding[] {
  const winner = state.players.find((player) => player.id === state.winnerId && !player.bankrupt)
  const eliminatedIds = [...(state.bankruptcyOrder ?? [])].reverse()
  const eliminated = eliminatedIds
    .map((id) => state.players.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player?.bankrupt))
  const ordered = winner
    ? [winner, ...rankByNetWorth(state).filter((player) => player.id !== winner.id), ...eliminated]
    : eliminated

  // Keep the result deterministic even for legacy or externally constructed states
  // that do not yet carry a complete elimination history.
  const included = new Set(ordered.map((player) => player.id))
  const remaining = state.players
    .filter((player) => player.bankrupt && !included.has(player.id))
    .sort((a, b) => b.id - a.id)
  return [...ordered, ...remaining].map((player) => {
    const propertyValue = calculatePropertyValue(state, player.id)
    return {
      playerId: player.id,
      playerName: player.name,
      bankrupt: player.bankrupt,
      cash: player.cash,
      propertyValue,
      netWorth: player.cash + propertyValue,
    }
  })
}

export function ownedBy(owners: GameState['owners'], playerId: number): number[] {
  return Object.keys(owners)
    .map(Number)
    .filter((i) => owners[i] === playerId)
    .sort((a, b) => a - b)
}

/** Calculate a player's deterministic property-repair charge; hotels count once, not as five houses. */
export function calculateRepairCost(
  state: GameState,
  playerId: number,
  houseCost: number,
  hotelCost: number,
): number {
  return ownedBy(state.owners, playerId).reduce((total, index) => {
    const space = getSpaces(state)[index]
    if (space.type !== 'property') return total
    const development = state.buildings[index]
    if (development === undefined) return total
    return total + (development === 'hotel' ? hotelCost : development * houseCost)
  }, 0)
}

/** Mortgage an owned purchasable space and credit its owner with half its price. */
/** A person may also raise money for the purchase or the bail they are deciding on. */
const MONEY_RAISING_PHASES: readonly Phase[] = ['jail', 'roll', 'decision', 'endTurn', 'debt']

export function mortgageProperty(state: GameState, index: number): GameState {
  if (
    !MONEY_RAISING_PHASES.includes(state.phase) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= getSpaces(state).length
  ) return state
  const space = getSpaces(state)[index]
  const ownerId = state.owners[index]
  if (!isPurchasable(space) || ownerId === undefined || state.mortgaged.includes(index)) return state
  const actorId = state.phase === 'debt'
    ? state.debt?.debtorId
    : state.players[state.current]?.id
  if (actorId === undefined || ownerId !== actorId) return state
  const owner = state.players.find((player) => player.id === ownerId)
  const creditor = state.debt?.creditorId === null
    ? undefined
    : state.players.find((player) => player.id === state.debt?.creditorId)
  if (
    !owner ||
    owner.bankrupt ||
    (state.phase === 'debt' && (
      !state.debt ||
      !Number.isFinite(state.debt.amount) ||
      state.debt.amount <= 0 ||
      (state.debt.creditorId !== null && (
        !creditor ||
        creditor.bankrupt ||
        creditor.id === owner.id
      ))
    ))
  ) return state

  if (space.type === 'property') {
    const groupHasBuildings = getSpaces(state).some((candidate, candidateIndex) =>
      candidate.type === 'property' &&
      candidate.group === space.group &&
      Object.hasOwn(state.buildings, candidateIndex),
    )
    if (groupHasBuildings) return state
  }

  return recordEvent({
    ...state,
    players: updatePlayer(state, ownerId, { cash: owner.cash + mortgageValueFor(state, space, index) }),
    mortgaged: [...state.mortgaged, index],
    message: `${owner.name} mortgaged ${space.name} and received ${mortgageValueFor(state, space, index)}.`,
  }, { type: 'propertyFinancing', action: 'mortgaged', propertyIndex: index, amount: mortgageValueFor(state, space, index) }, ownerId)
}

/**
 * Build one house on an owned street in a complete, unmortgaged colour group.
 * Building is allowed only during the active player's turn, never while debt
 * resolution or a game-over state is blocking normal play.
 */
/** Number of houses currently available in the bank. Hotels do not consume house tokens. */
export function availableHouseSupply(state: GameState): number {
  const housesInUse = Object.values(state.buildings).reduce(
    (total, development) => total + (typeof development === 'number' ? development : 0),
    0,
  )
  return Math.max(0, MAX_HOUSES - housesInUse)
}

/** Number of hotels currently available in the bank. */
export function availableHotelSupply(state: GameState): number {
  const hotelsInUse = Object.values(state.buildings).filter((development) => development === 'hotel').length
  return Math.max(0, MAX_HOTELS - hotelsInUse)
}

/** The player who may sell buildings of this street's colour now, and the streets of the colour. */
function getSeller(state: GameState, index: number) {
  if (
    !MONEY_RAISING_PHASES.includes(state.phase) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= getSpaces(state).length
  ) return null

  const space = getSpaces(state)[index]
  if (space.type !== 'property') return null

  const ownerId = state.owners[index]
  const actorId = state.phase === 'debt'
    ? state.debt?.debtorId
    : state.players[state.current]?.id
  if (ownerId === undefined || actorId === undefined || ownerId !== actorId) return null

  const owner = state.players.find((player) => player.id === ownerId)
  if (!owner || owner.bankrupt) return null
  if (state.phase === 'debt') {
    const creditor = state.debt?.creditorId === null
      ? undefined
      : state.players.find((player) => player.id === state.debt?.creditorId)
    if (
      !state.debt ||
      !Number.isFinite(state.debt.amount) ||
      state.debt.amount <= 0 ||
      (state.debt.creditorId !== null && (
        !creditor || creditor.bankrupt || creditor.id === owner.id
      ))
    ) return null
  }

  const group = getSpaces(state)
    .map((candidate, spaceIndex) => ({ space: candidate, index: spaceIndex }))
    .filter((entry) => entry.space.type === 'property' && entry.space.group === space.group)
  if (
    group.length === 0 ||
    group.some(({ index: groupIndex }) =>
      state.owners[groupIndex] !== owner.id || state.mortgaged.includes(groupIndex),
    )
  ) return null
  return { owner, space, group }
}

/**
 * Sell one house or hotel to the bank for half its group's house cost.
 * Houses must be sold evenly across the complete colour group. A hotel is
 * exchanged for four houses only when the bank has all four houses available.
 */
export function sellBuilding(state: GameState, index: number): GameState {
  const seller = getSeller(state, index)
  if (!seller) return state
  const { owner, space, group } = seller
  if (!Object.hasOwn(state.buildings, index) || !Number.isFinite(owner.cash)) return state
  const development = state.buildings[index]
  const cost = getHouseCost(state, space.group)
  const proceeds = cost / 2

  if (development !== 'hotel' && (
    !Number.isInteger(development) || development < 1 || development > 4
  )) return state

  const groupLevels = group.map(({ index: groupIndex }) => {
    const level = Object.hasOwn(state.buildings, groupIndex) ? state.buildings[groupIndex] : 0
    return level === 'hotel' ? 5 : level
  })
  if (groupLevels.some((level) => !Number.isInteger(level) || level < 0 || level > 5)) return state
  const nextGroupLevels = groupLevels.map((level, groupIndex) =>
    group[groupIndex].index === index ? (development === 'hotel' ? 4 : level - 1) : level,
  )
  if (Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1) return state

  if (development === 'hotel') {
    if (availableHouseSupply(state) < 4) return state
    return recordEvent({
      ...state,
      players: updatePlayer(state, owner.id, { cash: owner.cash + proceeds }),
      buildings: { ...state.buildings, [index]: 4 },
      message: `${owner.name} sold the hotel on ${space.name} for ${proceeds} and received four houses from the bank.`,
    }, { type: 'buildingChanged', action: 'soldBuilding', propertyIndex: index, previousLevel: 'hotel', nextLevel: 4, amount: proceeds }, owner.id)
  }

  const buildings = { ...state.buildings }
  if (development === 1) delete buildings[index]
  else buildings[index] = (development - 1) as 1 | 2 | 3

  return recordEvent({
    ...state,
    players: updatePlayer(state, owner.id, { cash: owner.cash + proceeds }),
    buildings,
    message: `${owner.name} sold a house on ${space.name} for ${proceeds}.`,
  }, { type: 'buildingChanged', action: 'soldBuilding', propertyIndex: index, previousLevel: development, nextLevel: development === 1 ? null : development - 1, amount: proceeds }, owner.id)
}

/**
 * Every building of a colour at once, for half of what they cost. The bank needs no spare houses for it: a
 * hotel sold on its own is swapped for four houses, and without them a debtor could not touch its value.
 */
export function sellColour(state: GameState, index: number): GameState {
  const seller = getSeller(state, index)
  if (!seller || !Number.isFinite(seller.owner.cash)) return state
  const { owner, space, group } = seller
  return group.reduce((next, { index: street }) => {
    const development = next.buildings[street]
    if (development === undefined) return next
    const amount = (development === 'hotel' ? 5 : development) * getHouseCost(state, space.group) / 2
    const buildings = { ...next.buildings }
    delete buildings[street]
    return recordEvent({
      ...next,
      players: updatePlayer(next, owner.id, { cash: next.players.find(({ id }) => id === owner.id)!.cash + amount }),
      buildings,
      message: `${owner.name} sold the buildings on ${getSpaces(state)[street].name} for ${amount}.`,
    }, { type: 'buildingChanged', action: 'soldBuilding', propertyIndex: street, previousLevel: development, nextLevel: null, amount }, owner.id)
  }, state)
}

export function buildHouse(state: GameState, index: number): GameState {
  if (
    !['jail', 'roll', 'decision', 'endTurn'].includes(state.phase) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= getSpaces(state).length
  ) return state

  const space = getSpaces(state)[index]
  if (space.type !== 'property') return state

  const ownerId = state.owners[index]
  const player = state.players[state.current]
  if (
    ownerId === undefined ||
    !player ||
    player.bankrupt ||
    ownerId !== player.id
  ) return state

  const group = getSpaces(state)
    .map((candidate, spaceIndex) => ({ space: candidate, index: spaceIndex }))
    .filter((entry) => entry.space.type === 'property' && entry.space.group === space.group)
  if (
    group.length === 0 ||
    group.some(({ index: groupIndex }) =>
      state.owners[groupIndex] !== player.id || state.mortgaged.includes(groupIndex),
    )
  ) return state

  const currentDevelopment = state.buildings[index] ?? 0
  if (typeof currentDevelopment !== 'number' || !Number.isInteger(currentDevelopment) ||
    currentDevelopment < 0 || currentDevelopment >= 4) return state
  const currentLevel = currentDevelopment

  const groupLevels = group.map(({ index: groupIndex }) => {
    const level = state.buildings[groupIndex] ?? 0
    return typeof level === 'number' ? level : 4
  })
  if (groupLevels.some((level) => !Number.isInteger(level) || level < 0 || level > 4)) return state

  const nextGroupLevels = groupLevels.map((level, groupIndex) =>
    group[groupIndex].index === index ? currentLevel + 1 : level,
  )
  if (Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1) return state

  if (availableHouseSupply(state) < 1) return state

  const cost = getHouseCost(state, space.group)
  if (!Number.isFinite(player.cash) || player.cash < cost) return state

  return recordEvent({
    ...state,
    players: updatePlayer(state, player.id, { cash: player.cash - cost }),
    buildings: { ...state.buildings, [index]: currentLevel + 1 as 1 | 2 | 3 | 4 },
    message: `${player.name} built a house on ${space.name} for ${cost}.`,
  }, { type: 'buildingChanged', action: 'builtHouse', propertyIndex: index, previousLevel: currentLevel || null, nextLevel: currentLevel + 1, amount: cost }, player.id)
}

/**
 * Upgrade a fully developed street to a hotel, returning its four houses to the bank.
 * Every street in the complete, unmortgaged colour group must have four houses or a hotel.
 */
export function buildHotel(state: GameState, index: number): GameState {
  if (
    !['jail', 'roll', 'decision', 'endTurn'].includes(state.phase) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= getSpaces(state).length
  ) return state

  const space = getSpaces(state)[index]
  if (space.type !== 'property') return state

  const player = state.players[state.current]
  if (
    !player ||
    player.bankrupt ||
    state.owners[index] !== player.id ||
    state.buildings[index] !== 4
  ) return state

  const group = getSpaces(state)
    .map((candidate, spaceIndex) => ({ space: candidate, index: spaceIndex }))
    .filter((entry) => entry.space.type === 'property' && entry.space.group === space.group)
  if (
    group.length === 0 ||
    group.some(({ index: groupIndex }) => {
      const development = state.buildings[groupIndex]
      return state.owners[groupIndex] !== player.id ||
        state.mortgaged.includes(groupIndex) ||
        (development !== 4 && development !== 'hotel')
    })
  ) return state

  if (availableHotelSupply(state) < 1) return state

  const cost = getHouseCost(state, space.group)
  if (!Number.isFinite(player.cash) || player.cash < cost) return state

  return recordEvent({
    ...state,
    players: updatePlayer(state, player.id, { cash: player.cash - cost }),
    buildings: { ...state.buildings, [index]: 'hotel' },
    message: `${player.name} built a hotel on ${space.name} for ${cost}.`,
  }, { type: 'buildingChanged', action: 'builtHotel', propertyIndex: index, previousLevel: 4, nextLevel: 'hotel', amount: cost }, player.id)
}

/**
 * One building on every street of the group that has the fewest: a house each, or a hotel each once
 * all have four houses. All of them or none, so the cash and the bank have to be enough for the lot.
 */
export function buildOnGroup(state: GameState, index: number): GameState {
  const spaces = getSpaces(state)
  const space = spaces[index]
  if (space?.type !== 'property') return state
  const level = (street: number) => { const built = state.buildings[street] ?? 0; return built === 'hotel' ? 5 : built }
  const streets = spaces.flatMap((candidate, street) => candidate.type === 'property' && candidate.group === space.group ? [street] : [])
  const lowest = Math.min(...streets.map(level))
  let next = state
  for (const street of streets) {
    if (level(street) !== lowest) continue
    const built = lowest === 4 ? buildHotel(next, street) : buildHouse(next, street)
    if (built === next) return state
    next = built
  }
  return next
}

/**
 * Release an owned mortgage by paying its principal plus 10% interest.
 * During debt resolution, only the debtor may unmortgage their own property.
 */
export function unmortgageProperty(state: GameState, index: number): GameState {
  if (
    !['roll', 'endTurn', 'debt'].includes(state.phase) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= getSpaces(state).length
  ) return state
  const space = getSpaces(state)[index]
  const ownerId = state.owners[index]
  if (!isPurchasable(space) || ownerId === undefined || !state.mortgaged.includes(index)) return state
  const actorId = state.phase === 'debt'
    ? state.debt?.debtorId
    : state.players[state.current]?.id
  if (actorId === undefined || ownerId !== actorId) return state
  const owner = state.players.find((player) => player.id === ownerId)
  const creditor = state.debt?.creditorId === null
    ? undefined
    : state.players.find((player) => player.id === state.debt?.creditorId)
  const cost = unmortgageCostFor(state, space, index)
  if (
    !owner ||
    owner.bankrupt ||
    !Number.isFinite(owner.cash) ||
    owner.cash < cost ||
    (state.phase === 'debt' && (
      !state.debt ||
      !Number.isFinite(state.debt.amount) ||
      state.debt.amount <= 0 ||
      (state.debt.creditorId !== null && (
        !creditor ||
        creditor.bankrupt ||
        creditor.id === owner.id
      ))
    ))
  ) return state
  return recordEvent({
    ...state,
    players: updatePlayer(state, ownerId, { cash: owner.cash - cost }),
    mortgaged: state.mortgaged.filter((spaceIndex) => spaceIndex !== index),
    message: `${owner.name} unmortgaged ${space.name} for ${cost}.`,
  }, { type: 'propertyFinancing', action: 'unmortgaged', propertyIndex: index, amount: cost }, ownerId)
}

/** Rent for landing on `index`, owned by `ownerId`. Pure; `diceTotal` is used for utilities. */
export function calculateRent(
  index: number,
  owners: GameState['owners'],
  diceTotal: number,
  mortgaged: GameState['mortgaged'] = [],
  buildings: GameState['buildings'] = {},
  edition: Edition = DEFAULT_EDITION,
): number {
  const board = edition.spaces.map(({ space }) => space)
  const space = board[index]
  const ownerId = owners[index]
  if (!space || ownerId === undefined || mortgaged.includes(index)) return 0
  const sameOwner = (candidate: BoardSpace, candidateIndex: number) => candidate.type === space.type && owners[candidateIndex] === ownerId
  switch (space.type) {
    case 'property': {
      const development = buildings[index]
      const level = development === 'hotel' ? 5 : development ?? 0
      const spaceId = edition.spaces[index]?.id
      const rents = edition.pricing.mode === 'custom'
        ? spaceId ? edition.pricing.propertyRents[spaceId] : undefined
        : PROPERTY_RENT[index]
      const rent = rents?.[level] ?? 0
      if (development !== undefined) return rent
      const group = board.filter((candidate) => candidate.type === 'property' && candidate.group === space.group)
      return group.every((candidate) => owners[board.indexOf(candidate)] === ownerId) ? rent * 2 : rent
    }
    case 'railroad': {
      const count = board.filter(sameOwner).length
      return getRailroadRentsForEdition(edition)[count - 1] ?? 0
    }
    case 'utility': {
      const count = board.filter(sameOwner).length
      return diceTotal * (getUtilityMultipliersForEdition(edition)[count - 1] ?? 0)
    }
    default:
      return 0
  }
}

function getEditionForState(state: Pick<GameState, 'editionId'>): Edition {
  return getEdition(state.editionId ?? DEFAULT_EDITION_ID)
}

function getSpaces(state: Pick<GameState, 'editionId'>): BoardSpace[] {
  const edition = getEditionForState(state)
  return edition.spaces.map(({ id, space }, index) => {
    const price = edition.pricing.mode === 'custom' ? edition.pricing.prices?.[id] : undefined
    if (space.type === 'tax') {
      return { ...space, amount: index === 4 ? edition.economy.incomeTax : edition.economy.luxuryTax }
    }
    if (isPurchasable(space) && price !== undefined) return { ...space, price }
    return space
  })
}

function getPrice(state: GameState, index: number): number {
  const space = getSpaces(state)[index]
  return isPurchasable(space) ? space.price : 0
}

function getHouseCost(state: GameState, group: import('../board/types').PropertyGroup): number {
  const pricing = getEditionForState(state).pricing
  return pricing.mode === 'custom' ? pricing.houseCosts[group] : HOUSE_COST_BY_GROUP[group]
}

function getRailroadRentsForEdition(edition: Edition): readonly number[] {
  return edition.pricing.mode === 'custom' ? edition.pricing.railroadRents : CLASSIC_RAILROAD_RENTS
}
function getUtilityMultipliersForEdition(edition: Edition): readonly number[] {
  return edition.pricing.mode === 'custom' ? edition.pricing.utilityMultipliers : CLASSIC_UTILITY_MULTIPLIERS
}

function roundMortgage(value: number, rounding: Edition['mortgage']['rounding']): number {
  return rounding === 'ceil' ? Math.ceil(value) : rounding === 'floor' ? Math.floor(value) : Math.round(value)
}
function mortgageValueFor(state: GameState, space: Purchasable, index: number): number {
  const edition = getEditionForState(state)
  const id = edition.spaces[index]?.id
  const override = edition.pricing.mode === 'custom' && id ? edition.pricing.mortgageValues?.[id] : undefined
  return override ?? roundMortgage(space.price * edition.mortgage.valueRatio, edition.mortgage.rounding)
}
function mortgageInterestFor(state: GameState, space: Purchasable, index: number): number {
  const edition = getEditionForState(state)
  return roundMortgage(mortgageValueFor(state, space, index) * edition.mortgage.interestRate, edition.mortgage.rounding)
}
/** What whoever gets these properties in a trade owes the bank at once for the mortgaged ones. */
export function transferInterest(state: GameState, properties: readonly number[]): number {
  return properties.reduce((total, index) => state.mortgaged.includes(index) ? total + mortgageInterestFor(state, getSpaces(state)[index] as Purchasable, index) : total, 0)
}
function unmortgageCostFor(state: GameState, space: Purchasable, index: number): number {
  return mortgageValueFor(state, space, index) + mortgageInterestFor(state, space, index)
}

/** Append a serializable domain event without changing transition semantics. */
export function recordEvent(state: GameState, event: GameEventPayload, actorId: number | null = state.players[state.current]?.id ?? null): GameState {
  const history = state.events ?? []
  const turn = history.filter((entry) => entry.type === 'turnEnded').length + 1
  const next = { id: (history[history.length - 1]?.id ?? 0) + 1, turn, actorId, ...event } as GameEvent
  return { ...state, events: [...history, next] }
}

function hasRule(state: GameState, rule: HouseRule): boolean {
  return Boolean(state.houseRules?.includes(rule))
}

/** With the Free Parking house rule, money paid to the bank waits there for whoever lands on it. */
function intoPot(state: GameState, amount: number): GameState {
  return hasRule(state, 'parkingPot') && amount > 0 ? { ...state, parkingPot: (state.parkingPot ?? 0) + amount } : state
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
  const phase = state.doublesCount === 0 || player.inJail ? 'endTurn' : 'roll'
  if (state.debt) return { ...state, phase: 'debt', debtResumePhase: phase }
  return {
    ...state,
    phase,
    debtResumePhase: null,
    message: phase === 'roll' ? `${state.message} Doubles — ${player.name} rolls again.` : state.message,
  }
}

function sendToJail(state: GameState, playerId: number): GameState {
  const jailIndex = getEditionForState(state).spaces.findIndex(({ id }) => id === getEditionForState(state).corners.jail)
  return { ...state, players: updatePlayer(state, playerId, { position: jailIndex, inJail: true, jailAttempts: 0 }) }
}

function assertDice(dice: readonly [number, number]) {
  if (dice.length !== 2 || dice.some((die) => !Number.isInteger(die) || die < 1 || die > 6)) {
    throw new RangeError('Each die must be an integer between 1 and 6.')
  }
}

/** Roll and move the active player; resolves rent or opens a buy decision. */
export function rollAndMove(state: GameState, dice: readonly [number, number]): GameState {
  if (state.phase === 'gameOver' || state.phase !== 'roll') return state
  assertDice(dice)
  const doublesCount = dice[0] === dice[1] ? state.doublesCount + 1 : 0
  const player = state.players[state.current]

  const rolled = recordEvent({ ...state, dice }, { type: 'diceRolled', dice, total: dice[0] + dice[1], doubles: dice[0] === dice[1], context: 'turn' }, player.id)

  if (doublesCount >= JAIL_AFTER_DOUBLES) {
    const jailed = recordEvent(sendToJail({ ...rolled, doublesCount }, player.id), { type: 'jail', action: 'sent', reason: 'threeDoubles' }, player.id)
    return {
      ...jailed,
      phase: 'endTurn',
      message: `${player.name} rolled doubles three times in a row and goes to Jail.`,
    }
  }

  return moveActivePlayer(rolled, dice, doublesCount)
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
  const position = raw % getSpaces(state).length
  const salary = raw >= getSpaces(state).length ? getEditionForState(state).economy.goSalary * (position === 0 && hasRule(state, 'doubleSalary') ? 2 : 1) : 0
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
      ...(raw >= getSpaces(state).length ? afterLap(state) : {}),
    }),
    phase: 'endTurn',
  }
  const moved = recordEvent(next, { type: 'playerMoved', from: player.position, to: position, steps: total, viaCard: false, passedGo: salary > 0, salary }, player.id)
  return landOn(moved, `${player.name} rolled ${total} and landed on ${getSpaces(state)[position].name}.`)
}

/** With the house rule about the first lap, passing GO allows the player to buy. */
const afterLap = (state: GameState): Partial<Player> => hasRule(state, 'firstLap') ? { lapped: true } : {}

/** By a house rule the owner of a space gets no rent while they are in Jail. */
export function isRentWaived(state: GameState, propertyIndex: number): boolean {
  return hasRule(state, 'noRentInJail') && Boolean(state.players.find(({ id }) => id === state.owners[propertyIndex])?.inJail)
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
  const space = getSpaces(state)[position]
  const ownerId = state.owners[position]
  const diceTotal = state.dice ? state.dice[0] + state.dice[1] : 0

  switch (space.type) {
    case 'corner':
      switch (space.kind) {
        case 'go':
          return settle({ ...state, message: landed })
        case 'jail':
          return settle({ ...state, message: landed })
        case 'freeParking': {
          const pot = state.parkingPot ?? 0
          if (pot === 0) return settle({ ...state, message: landed })
          return settle(recordEvent({
            ...state,
            parkingPot: 0,
            players: updatePlayer(state, player.id, { cash: player.cash + pot }),
            message: `${landed} ${player.name} collects $${pot}.`,
          }, { type: 'cashCollected', reason: 'parking', amount: pot }, player.id))
        }
        case 'goToJail':
          return { ...recordEvent(sendToJail(state, player.id), { type: 'jail', action: 'sent', reason: 'goToJail' }, player.id), message: `${landed} ${player.name} goes to Jail.` }
        default:
          return assertNever(space.kind)
      }
    case 'card':
      return drawCard(state, space.deck, landed)
    case 'tax': {
      const taxAmount = position === 4 ? getEditionForState(state).economy.incomeTax : getEditionForState(state).economy.luxuryTax
      const paid = chargePayment(state, player.id, null, taxAmount, 'tax')
      return settle({ ...paid, message: `${landed} ${paid.message}` })
    }
    case 'property':
    case 'railroad':
    case 'utility':
      if (ownerId === undefined) {
        if (hasRule(state, 'firstLap') && !player.lapped) {
          return settle(recordEvent({ ...state, message: `${landed} ${player.name} cannot buy before passing GO.` }, { type: 'purchaseDeclined', propertyIndex: position, firstLap: true }, player.id))
        }
        const decision: GameState = { ...state, phase: 'decision', message: `${landed} Buy it for ${space.price}?` }
        // Whoever can raise what is missing decides; for everyone else the auction starts at once. Of the computers
        // only the hard ones raise money for a purchase.
        if (player.cash < space.price && !((player.controller !== 'computer' || player.difficulty === 'hard') && canRaiseMissing(decision))) {
          if (hasRule(state, 'noAuctions')) return leaveWithBank({ ...state, message: `${landed} ${player.name} cannot afford ${space.name}.` }, position, true)
          return startAuction({
            ...state,
            phase: 'decision',
            message: `${landed} ${player.name} cannot afford ${space.name}; auction starts.`,
          }, position)
        }
        return decision
      }
      if (ownerId !== player.id) {
        if (state.mortgaged.includes(position)) {
          return settle({ ...state, message: `${landed} ${space.name} is mortgaged; no rent is due.` })
        }
        if (isRentWaived(state, position)) {
          return settle(recordEvent({ ...state, message: `${landed} The owner is in Jail; no rent is due.` }, { type: 'rentWaived', propertyIndex: position, ownerId }, player.id))
        }
        let rent = calculateRent(position, state.owners, diceTotal, state.mortgaged, state.buildings, getEditionForState(state))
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
  const card = getEditionForState(state).decks[deckName][id]
  const keep = card.effect.type === 'jailFree'
  const withDeck: GameState = {
    ...state,
    randomState,
    decks: {
      ...state.decks,
      [deckName]: { draw: rest, discard: keep ? discard : [...discard, id] },
    },
  }
  const drawn = recordEvent(withDeck, { type: 'cardDrawn', deck: deckName, cardId: id }, state.players[state.current].id)
  return applyCard(drawn, deckName, card, `${landed} Drew ${DECK_LABELS[deckName]}: "${card.text}"`)
}

function applyCard(state: GameState, deck: DeckName, card: EditionCard, intro: string): GameState {
  const player = state.players[state.current]
  const effect = card.effect
  const finish = (next: GameState, outcome: string): GameState => ({
    ...next,
    lastCard: { deck, text: card.text, outcome },
    message: `${intro} ${outcome}`,
  })
  /** Moves the player to `target`, paying GO salary when `forward` and the move wraps past GO. */
  const moveTo = (target: number, forward: boolean, rule: RentRule): GameState => {
    const salary = forward && target < player.position ? getEditionForState(state).economy.goSalary : 0
    const outcome = `${player.name} moves to ${getSpaces(state)[target].name}${salary ? ` and collects $${salary} for passing GO` : ''}.`
    const moved: GameState = {
      ...state,
      players: updatePlayer(state, player.id, { position: target, cash: player.cash + salary, ...(forward && target < player.position ? afterLap(state) : {}) }),
      phase: 'endTurn',
      lastCard: { deck, text: card.text, outcome },
    }
    const movement = recordEvent(moved, { type: 'playerMoved', from: player.position, to: target, steps: (forward ? 1 : -1) * (forward
      ? (target - player.position + getSpaces(state).length) % getSpaces(state).length
      : (player.position - target + getSpaces(state).length) % getSpaces(state).length), viaCard: true, passedGo: salary > 0, salary }, player.id)
    return landOn(movement, `${intro} ${outcome}`, rule)
  }

  switch (effect.type) {
    case 'collect':
      return settle(
        finish(
          recordEvent({ ...state, players: updatePlayer(state, player.id, { cash: player.cash + effect.amount }) }, { type: 'cashCollected', reason: 'card', amount: effect.amount }, player.id),
          `${player.name} collects $${effect.amount}.`,
        ),
      )
    case 'pay': {
      const paid = chargePayment(state, player.id, null, effect.amount, 'card')
      return settle(finish(paid, paid.message))
    }
    case 'repair': {
      const amount = calculateRepairCost(state, player.id, effect.houseCost, effect.hotelCost)
      const paid = chargePayment(state, player.id, null, amount, 'property repairs')
      return settle(finish(paid, paid.message))
    }
    case 'payEach': {
      const payments = playersAfterActiveInTurnOrder(state.players, state.current).map((other) => ({
        debtorId: player.id,
        creditorId: other.id,
        amount: effect.amount,
      }))
      const next = processPendingPayments({ ...state, pendingPayments: payments })
      const shortfall = next.debt?.debtorId === player.id
        ? ` ${player.name} still owes ${next.debt.amount} to ${state.players.find((p) => p.id === next.debt?.creditorId)?.name ?? 'the bank'}.`
        : ''
      return settle(finish(next, `${player.name} pays ${effect.amount} to each other player.${shortfall}`))
    }
    case 'collectFromEach': {
      const payments = playersAfterActiveInTurnOrder(state.players, state.current).map((other) => ({
        debtorId: other.id,
        creditorId: player.id,
        amount: effect.amount,
      }))
      const next = processPendingPayments({ ...state, pendingPayments: payments })
      const shortfall = next.debt
        ? ` ${state.players.find((p) => p.id === next.debt?.debtorId)?.name ?? 'A player'} still owes $${next.debt.amount} to ${player.name}.`
        : ''
      return settle(finish(next, `${player.name} collects $${effect.amount} from each other player.${shortfall}`))
    }
    case 'moveTo':
      return moveTo(getEditionForState(state).spaces.findIndex((s) => s.id === effect.spaceId), true, 'normal')
    case 'nearest':
      return moveTo(
        nearestSpace(state, player.position, effect.kind),
        true,
        effect.kind === 'railroad' ? 'doubleRailroad' : 'tenTimesDice',
      )
    case 'moveBack':
      return moveTo((player.position - effect.spaces + getSpaces(state).length) % getSpaces(state).length, false, 'normal')
    case 'goToJail': {
      const jailPosition = getEditionForState(state).spaces.findIndex(({ id }) => id === getEditionForState(state).corners.jail)
      const moved = sendToJail(state, player.id)
      const movement = recordEvent(moved, {
        type: 'playerMoved',
        from: player.position,
        to: jailPosition,
        steps: (jailPosition - player.position + getSpaces(state).length) % getSpaces(state).length,
        viaCard: true,
        passedGo: false,
        salary: 0,
      }, player.id)
      const jailed = recordEvent({ ...movement, phase: 'endTurn' }, { type: 'jail', action: 'sent', reason: 'card' }, player.id)
      return finish(jailed, `${player.name} goes directly to Jail.`)
    }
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
function nearestSpace(state: GameState, from: number, kind: 'railroad' | 'utility'): number {
  for (let step = 1; step <= getSpaces(state).length; step++) {
    const index = (from + step) % getSpaces(state).length
    if (getSpaces(state)[index].type === kind) return index
  }
  throw new Error(`No ${kind} on the board.`)
}

/** True when the jailed active player holds a Get Out of Jail Free card. */
export function canUseJailCard(state: GameState): boolean {
  return state.phase !== 'gameOver' && state.phase === 'jail' && state.players[state.current].jailFreeCards.length > 0
}

/** Use a held Get Out of Jail Free card: the player is released and the card returns to its deck. */
export function useJailCard(state: GameState): GameState {
  if (!canUseJailCard(state)) return state
  const player = state.players[state.current]
  const [deckName, ...held] = player.jailFreeCards
  const jailFreeId = getEditionForState(state).decks[deckName].findIndex((c) => c.effect.type === 'jailFree')
  const deck = state.decks[deckName]
  return recordEvent({
    ...state,
    players: updatePlayer(state, player.id, { inJail: false, jailAttempts: 0, jailFreeCards: held }),
    decks: { ...state.decks, [deckName]: { ...deck, discard: [...deck.discard, jailFreeId] } },
    phase: 'roll',
    dice: null,
    doublesCount: 0,
    message: `${player.name} uses a Get Out of Jail Free card and is released. Roll to move.`,
  }, { type: 'jail', action: 'releasedByCard', reason: 'card' }, player.id)
}

/** Bail is affordable only with enough cash; bankruptcy is out of scope. */
export function canPayBail(state: GameState): boolean {
  return state.phase !== 'gameOver' && state.phase === 'jail' && state.players[state.current].cash >= getEditionForState(state).economy.jailBail
}

/** Pay bail at the start of a Jail turn: release the player, who then rolls normally. */
export function payBail(state: GameState): GameState {
  if (!canPayBail(state)) return state
  const player = state.players[state.current]
  return recordEvent({
    ...intoPot(state, getEditionForState(state).economy.jailBail),
    players: updatePlayer(state, player.id, {
      cash: player.cash - getEditionForState(state).economy.jailBail,
      inJail: false,
      jailAttempts: 0,
    }),
    phase: 'roll',
    dice: null,
    doublesCount: 0,
    message: `${player.name} pays ${getEditionForState(state).economy.jailBail} bail and is released. Roll to move.`,
  }, { type: 'jail', action: 'releasedByBail', reason: 'bail', amount: getEditionForState(state).economy.jailBail }, player.id)
}

/** Doubles attempts the player still has in the current Jail stay. */
export function jailAttemptsLeft(player: Player): number {
  return MAX_JAIL_ATTEMPTS - player.jailAttempts
}

/**
 * Attempt to roll doubles out of Jail. Doubles release and move the player without an extra roll;
 * a miss ends the turn, except the third miss which charges mandatory bail before moving.
 * If bail is unaffordable, the resulting debt pauses the game while the player remains jailed.
 */
export function rollForDoubles(state: GameState, dice: readonly [number, number]): GameState {
  if (state.phase === 'gameOver' || state.phase !== 'jail') return state
  assertDice(dice)
  const player = state.players[state.current]

  const rolled = recordEvent({ ...state, dice }, { type: 'diceRolled', dice, total: dice[0] + dice[1], doubles: dice[0] === dice[1], context: 'jail' }, player.id)
  if (dice[0] === dice[1]) {
    const released = recordEvent(rolled, { type: 'jail', action: 'releasedByDoubles', reason: 'doubles', dice }, player.id)
    const moved = moveActivePlayer(released, dice, 0)
    return { ...moved, message: `${player.name} rolled doubles and leaves Jail. ${moved.message}` }
  }
  const attempts = player.jailAttempts + 1
  if (attempts < MAX_JAIL_ATTEMPTS) {
    return recordEvent({
      ...rolled,
      dice,
      players: updatePlayer(rolled, player.id, { jailAttempts: attempts }),
      phase: 'endTurn',
      message: `${player.name} failed to roll doubles (attempt ${attempts} of ${MAX_JAIL_ATTEMPTS}) and stays in Jail.`,
    }, { type: 'jail', action: 'attemptFailed', reason: 'doubles', attempt: attempts, dice }, player.id)
  }
  // Third failure: mandatory bail uses the shared payment flow. An unaffordable
  // bail pauses the turn before the player leaves Jail.
  const charged = chargePayment(
    { ...rolled, dice, debtContinuation: { type: 'jailBail', dice }, players: updatePlayer(rolled, player.id, { jailAttempts: attempts }) },
    player.id,
    null,
    getEditionForState(state).economy.jailBail,
    'bail',
  )
  if (charged.debt) {
    return { ...charged, message: `${player.name} failed a third time. ${charged.message}` }
  }
  const released = recordEvent({
    ...charged,
    debtContinuation: null,
    players: updatePlayer(charged, player.id, { inJail: false, jailAttempts: 0 }),
  }, { type: 'jail', action: 'releasedByBail', reason: 'bail', amount: getEditionForState(state).economy.jailBail }, player.id)
  const moved = moveActivePlayer(released, dice, 0)
  return { ...moved, message: `${player.name} failed a third time. ${charged.message} ${moved.message}` }
}

/**
 * Shared payment flow for every mandatory charge. Pays available cash, credits
 * a player creditor when applicable, and pauses the game with one blocking debt
 * when the debtor cannot cover the full amount.
 */
export function chargePayment(
  state: GameState,
  debtorId: number,
  creditorId: number | null,
  amount: number,
  label = '',
): GameState {
  if (state.phase === 'gameOver' || state.debt || !Number.isFinite(amount) || amount < 0) return state
  const debtor = state.players.find((p) => p.id === debtorId)
  const creditor = creditorId === null ? undefined : state.players.find((p) => p.id === creditorId)
  if (
    !debtor ||
    debtor.bankrupt ||
    (creditorId !== null && (!creditor || creditor.bankrupt || creditor.id === debtorId))
  ) return state

  const paid = Math.min(Math.max(0, debtor.cash), amount)
  const unpaid = amount - paid
  const players = state.players.map((p) => {
    if (p.id === debtorId) return { ...p, cash: Math.max(0, p.cash - paid) }
    if (p.id === creditorId) return { ...p, cash: p.cash + paid }
    return p
  })
  const debt = unpaid > 0 ? { debtorId, creditorId, amount: unpaid } : null
  const subject = label && label !== 'card' ? ` ${label}` : ''
  const message = unpaid > 0
    ? creditor
      ? `${debtor.name} owes ${creditor.name} $${amount}${subject} but could pay only $${paid} ($${unpaid} unpaid).`
      : `${debtor.name} owes $${amount}${subject} but can pay only $${paid} ($${unpaid} unpaid).`
    : creditor
      ? `${debtor.name} pays ${creditor.name} $${amount}${subject}.`
      : `${debtor.name} pays $${amount}${subject}.`

  const updated: GameState = { ...(creditorId === null ? intoPot(state, paid) : state), players, debt, phase: debt ? 'debt' : state.phase, message }
  const paymentEvent = label === 'rent'
    ? recordEvent(updated, { type: 'rentPaid', propertyIndex: debtor.position, debtorId, creditorId: creditorId!, amount, paid, unpaid }, debtorId)
    : label === 'tax'
      ? recordEvent(updated, { type: 'taxPaid', propertyIndex: debtor.position, tax: debtor.position === 4 ? 'income' : 'luxury', amount, paid, unpaid }, debtorId)
      : recordEvent(updated, { type: 'payment', reason: label === 'bail' ? 'bail' : label.includes('repair') ? 'repair' : label.includes('card') ? 'card' : 'other', debtorId, creditorId, amount, paid, unpaid }, debtorId)
  return unpaid > 0 ? recordEvent(paymentEvent, { type: 'debt', action: 'incurred', debtorId, creditorId, amount: unpaid }, debtorId) : paymentEvent
}

/**
 * Pay the outstanding debt in full once the debtor has enough cash. Any queued
 * card payments are then processed in order, and the interrupted action resumes.
 */
export function canPayDebt(state: GameState): boolean {
  if (state.phase === 'gameOver' || state.phase !== 'debt' || !state.debt) return false
  const { debtorId, creditorId, amount } = state.debt
  const debtor = state.players.find((player) => player.id === debtorId)
  const creditor = creditorId === null
    ? undefined
    : state.players.find((player) => player.id === creditorId)
  return Boolean(
    debtor &&
    !debtor.bankrupt &&
    debtor.cash >= amount &&
    (creditorId === null || (creditor && !creditor.bankrupt && creditor.id !== debtorId)),
  )
}

/** Enter the terminal phase as soon as elimination leaves a single player. */
function finishIfOnePlayerRemains(state: GameState): GameState {
  const survivors = state.players.filter((player) => !player.bankrupt)
  if (survivors.length !== 1) return { ...state, winnerId: null }
  return finishGame(state, survivors[0], `${survivors[0].name} wins! All other players are bankrupt.`)
}

/** Enter the terminal phase with the given winner and clear everything still pending. */
function finishGame(state: GameState, winner: Player, message: string): GameState {
  return recordEvent({
    ...state,
    current: state.players.findIndex((player) => player.id === winner.id),
    winnerId: winner.id,
    phase: 'gameOver',
    debt: null,
    debtResumePhase: null,
    pendingPayments: [],
    debtContinuation: null,
    bankAuctionQueue: null,
    auction: null,
    // Properties that went back to the bank with their mortgage are not auctioned any more.
    mortgaged: state.mortgaged.filter((index) => state.owners[index] !== undefined),
    dice: null,
    lastCard: null,
    doublesCount: 0,
    message,
  }, { type: 'gameWon', winnerId: winner.id }, winner.id)
}

/** End the game when a turn would start after the last round; the highest net worth wins. */
export function finishIfRoundLimitPassed(state: GameState): GameState {
  if (!state.roundLimit || (state.round ?? 1) <= state.roundLimit) return state
  if (state.phase !== 'roll' && state.phase !== 'jail') return state
  const winner = rankByNetWorth(state)[0]
  return finishGame(
    { ...state, round: state.roundLimit },
    winner,
    `${winner.name} wins with the highest net worth after ${state.roundLimit} rounds.`,
  )
}

/** Ends a game without debts at once, by net worth. Trades and auctions that are not decided yet are off. */
export function finishEarly(state: GameState): GameState {
  if (state.phase === 'gameOver' || state.debt) return state
  const winner = rankByNetWorth(state)[0]
  return finishGame({ ...state, trade: null, finishedEarly: true }, winner, `${winner.name} wins with the highest net worth; the game was finished early.`)
}

/** The richest player who is still in the game. */
export function getLeader(state: GameState): Player {
  return rankByNetWorth(state)[0]
}

/** The round of the next turn: the turn passing the seat that began the game completes a round. */
function roundAfterTurn(state: GameState, next: number): number {
  const place = (seat: number) => (seat - (state.firstPlayer ?? 0) + state.players.length) % state.players.length
  return (state.round ?? 1) + (place(next) <= place(state.current) ? 1 : 0)
}

/** Adds everyone's net worth when `after` stands in a later round than `before`. */
function withWorthOfRound(before: GameState, after: GameState): GameState {
  if (!after.worthHistory || (after.round ?? 1) <= (before.round ?? 1)) return after
  return { ...after, worthHistory: [...after.worthHistory, after.players.map(({ id }) => calculateNetWorth(after, id))] }
}

/** Start the first queued bank auction only after all blocking payments clear. */
function startNextBankAuction(state: GameState): GameState {
  const queue = state.bankAuctionQueue
  if (state.debt || state.phase === 'gameOver' || state.phase === 'auction') return state
  if (!queue) return finishIfRoundLimitPassed(state)
  if (hasRule(state, 'noAuctions')) {
    // The bank keeps what a bankrupt player owned, free of any mortgage, until somebody lands there.
    return finishIfRoundLimitPassed({
      ...state,
      mortgaged: state.mortgaged.filter((index) => state.owners[index] !== undefined),
      bankAuctionQueue: null,
      phase: queue.resumePhase,
    })
  }
  if (queue.propertyIndices.length === 0) {
    return finishIfRoundLimitPassed({ ...state, bankAuctionQueue: null, phase: queue.resumePhase })
  }
  const propertyIndex = queue.propertyIndices[0]
  const space = getSpaces(state)[propertyIndex]
  if (!isPurchasable(space) || state.owners[propertyIndex] !== undefined) {
    return startNextBankAuction({
      ...state,
      bankAuctionQueue: { ...queue, propertyIndices: queue.propertyIndices.slice(1) },
    })
  }
  const participants = [
    ...state.players.slice(state.current),
    ...state.players.slice(0, state.current),
  ].filter((player) => !player.bankrupt).map((player) => ({ playerId: player.id, status: 'active' as const }))
  if (participants.length === 0) return state
  const auction: NonNullable<GameState['auction']> = {
    propertyIndex, participants, turnOrder: participants.map(({ playerId }) => playerId),
    currentBidderId: participants[0].playerId, currentBid: 0, highestBidderId: null,
  }
  const readyAuction = advanceAuction(auction, state.players, participants[participants.length - 1].playerId)
  const bidder = state.players.find((player) => player.id === readyAuction.currentBidderId)
  const started: GameState = {
    ...state, phase: 'auction', auction: readyAuction,
    bankAuctionQueue: { ...queue, propertyIndices: queue.propertyIndices.slice(1) },
    message: 'Bank auction for ' + space.name + ' started. ' + (bidder?.name ?? 'No eligible player') + ' bids first.',
  }
  const auctionStarted = recordEvent(started, { type: 'auction', action: 'started', propertyIndex }, null)
  return readyAuction.currentBidderId === null ? finishAuction(auctionStarted) : auctionStarted
}
function processPendingPayments(state: GameState): GameState {
  // A queued obligation is valid only while both parties remain in play. Remove
  // stale and malformed entries before advancing so bankruptcy can never leave
  // a payment to or from an eliminated player in the active queue.
  const payments = state.pendingPayments.filter((payment) => {
    const debtor = state.players.find((player) => player.id === payment.debtorId)
    const creditor = payment.creditorId === null
      ? undefined
      : state.players.find((player) => player.id === payment.creditorId)
    return Boolean(
      debtor &&
      !debtor.bankrupt &&
      (payment.creditorId === null || (creditor && !creditor.bankrupt && creditor.id !== debtor.id)) &&
      Number.isFinite(payment.amount) &&
      payment.amount >= 0,
    )
  })
  let next: GameState = { ...state, pendingPayments: payments }
  for (let i = 0; i < payments.length; i++) {
    const payment = payments[i]
    next = chargePayment(next, payment.debtorId, payment.creditorId, payment.amount)
    if (next.debt) {
      return { ...next, pendingPayments: payments.slice(i + 1), phase: 'debt' }
    }
  }
  const resolved = finishIfOnePlayerRemains({
    ...next,
    pendingPayments: [],
    phase: next.debtResumePhase ?? 'endTurn',
    debtResumePhase: null,
  })
  return startNextBankAuction(resolved)
}

/** Run an active player's deferred action only after every debt is cleared. */
function resumeDebtContinuation(
  state: GameState,
  continuation: GameState['debtContinuation'],
): GameState {
  if (!continuation || state.debt || state.phase === 'auction' || state.phase === 'gameOver') return state
  const player = state.players[state.current]
  if (!player || player.bankrupt) return { ...state, debtContinuation: null }

  const released = recordEvent({
    ...state,
    debtContinuation: null,
    players: updatePlayer(state, player.id, { inJail: false, jailAttempts: 0 }),
  }, { type: 'jail', action: 'releasedByBail', reason: 'bail', amount: getEditionForState(state).economy.jailBail }, player.id)
  const moved = moveActivePlayer(released, continuation.dice, 0)
  return { ...moved, message: `${player.name} pays the required bail and leaves Jail. ${moved.message}` }
}

/** Resolve the current obligation, regardless of whose turn it is. */
export function payDebt(state: GameState): GameState {
  if (!canPayDebt(state) || !state.debt) return state
  const { debtorId, creditorId, amount } = state.debt
  const debtor = state.players.find((player) => player.id === debtorId)!
  const creditor = creditorId === null
    ? undefined
    : state.players.find((player) => player.id === creditorId)
  const paid: GameState = {
    ...(creditorId === null ? intoPot(state, amount) : state),
    players: state.players.map((player) => {
      if (player.id === debtorId) return { ...player, cash: player.cash - amount }
      if (player.id === creditorId) return { ...player, cash: player.cash + amount }
      return player
    }),
    debt: null,
    phase: 'debt',
    message: creditor
      ? `${debtor.name} pays ${creditor.name} ${amount} and clears the debt.`
      : `${debtor.name} pays ${amount} to the bank and clears the debt.`,
  }
  const settled = recordEvent(paid, { type: 'debt', action: 'settled', debtorId, creditorId, amount, paid: amount }, debtorId)
  const next = processPendingPayments(settled)
  return resumeDebtContinuation(next, state.debtContinuation)
}

/**
 * Declare bankruptcy to the current creditor. A player creditor receives the
 * debtor's remaining assets; the bank releases properties and recycles Jail
 * cards. Both paths use the same elimination and debt-cleanup transition.
 */
export function declareBankruptcy(state: GameState): GameState {
  if (state.phase === 'gameOver' || state.phase !== 'debt' || !state.debt) return state
  const { debtorId, creditorId } = state.debt
  const debtor = state.players.find((player) => player.id === debtorId)
  const creditor = creditorId === null
    ? undefined
    : state.players.find((player) => player.id === creditorId)
  if (!debtor || debtor.bankrupt || (creditorId !== null && (!creditor || creditor.bankrupt || creditor.id === debtorId))) {
    return state
  }

  const transferredProperties = ownedBy(state.owners, debtorId)
  // Buildings are liquidated before properties change hands. Each house and each
  // hotel returns half of the group's construction price; removing the entries
  // also returns the physical tokens to the bank's derived supply.
  const buildingProceeds = Object.entries(state.buildings).reduce((total, [spaceIndex, development]) => {
    if (state.owners[Number(spaceIndex)] !== debtorId) return total
    const space = getSpaces(state)[Number(spaceIndex)]
    if (space.type !== 'property') return total
    const buildingCount = development === 'hotel' ? 1 : development
    return total + buildingCount * getHouseCost(state, space.group) / 2
  }, 0)
  const buildings = Object.fromEntries(
    Object.entries(state.buildings).filter(([spaceIndex]) => state.owners[Number(spaceIndex)] !== debtorId),
  )
  const owners: Record<number, number> = {}
  for (const [space, ownerId] of Object.entries(state.owners)) {
    if (ownerId !== debtorId) owners[Number(space)] = ownerId
    else if (creditor) owners[Number(space)] = creditor.id
  }
  // Held Jail cards are absent from both deck piles. Transfer them between player hands
  // without returning them to draw/discard; only bank bankruptcy recycles the cards.
  const decks = { ...state.decks }
  if (!creditor) {
    for (const deckName of debtor.jailFreeCards) {
      const jailFreeId = getEditionForState(state).decks[deckName].findIndex((card) => card.effect.type === 'jailFree')
      if (jailFreeId >= 0) {
        decks[deckName] = {
          ...decks[deckName],
          discard: [...decks[deckName].discard, jailFreeId],
        }
      }
    }
  }

  let players = updatePlayer(state, debtorId, {
    bankrupt: true,
    cash: 0,
    position: -1,
    inJail: false,
    jailAttempts: 0,
    jailFreeCards: [],
  })
  if (creditor) {
    players = players.map((player) => player.id === creditor.id
      ? {
          ...player,
          cash: player.cash + debtor.cash + buildingProceeds,
          jailFreeCards: [...player.jailFreeCards, ...debtor.jailFreeCards],
        }
      : player)
  }

  const transferredPropertyNames = transferredProperties.map((index) => getSpaces(state)[index].name)
  const assetSummary = creditor
    ? `${creditor.name} receives ${debtor.cash + buildingProceeds} (${debtor.cash} cash and ${buildingProceeds} from buildings), ${transferredPropertyNames.length} properties (${transferredPropertyNames.join(', ') || 'none'}) and ${debtor.jailFreeCards.length} Get Out of Jail Free card(s).`
    : 'Their properties are now unowned and Jail cards return to their decks.'

  const remainingPayments = state.pendingPayments.filter(
    (payment) => payment.debtorId !== debtorId && payment.creditorId !== debtorId,
  )
  const bankruptingActivePlayer = debtorId === state.players[state.current]?.id
  const nextCurrent = bankruptingActivePlayer
    ? Array.from({ length: players.length }, (_, offset) =>
        (state.current + offset + 1) % players.length,
      ).find((index) => !players[index].bankrupt) ?? state.current
    : state.current
  // The next player starts their turn here instead of through endTurn, so Jail applies here too.
  const resumePhase = bankruptingActivePlayer
    ? players[nextCurrent].inJail ? 'jail' as const : 'roll' as const
    : state.debtResumePhase ?? 'endTurn'
  // What the running auctions return to belongs to the active player, so it goes with them.
  const bankAuctionResumePhase: NonNullable<GameState['bankAuctionQueue']>['resumePhase'] =
    (bankruptingActivePlayer ? undefined : state.bankAuctionQueue?.resumePhase) ??
    (resumePhase === 'gameOver' ? 'endTurn' : resumePhase)
  const survivors = players.filter((player) => !player.bankrupt).length
  const endsGame = survivors === 1 || hasRule(state, 'firstBankruptcy')
  const bankruptState = withWorthOfRound(state, {
    ...state,
    current: nextCurrent,
    // The bankruptcy that ends the game does it in this round; no turn follows it.
    round: bankruptingActivePlayer && !endsGame ? roundAfterTurn(state, nextCurrent) : state.round ?? 1,
    dice: bankruptingActivePlayer ? null : state.dice,
    doublesCount: bankruptingActivePlayer ? 0 : state.doublesCount,
    debtResumePhase: resumePhase, 
    players,
    bankruptcyOrder: [...(state.bankruptcyOrder ?? []), debtorId],
    bankruptcySummary: {
      debtorName: debtor.name,
      creditorName: creditor?.name ?? null,
      cash: creditor ? debtor.cash : 0,
      properties: creditor ? transferredPropertyNames : [],
      buildingProceeds,
      jailFreeCards: creditor ? [...debtor.jailFreeCards] : [],
    },
    owners,
    buildings,
    decks,
    debt: null,
    pendingPayments: remainingPayments,
    bankAuctionQueue: creditor
      ? state.bankAuctionQueue && { ...state.bankAuctionQueue, resumePhase: bankAuctionResumePhase }
      : (() => {
          const returnedProperties = transferredProperties
            .filter((index) => isPurchasable(getSpaces(state)[index]))
            .sort((a, b) => a - b)
          if (returnedProperties.length === 0 && !state.bankAuctionQueue) return null
          return {
            propertyIndices: [
              ...(state.bankAuctionQueue?.propertyIndices ?? []),
              ...returnedProperties,
            ].sort((a, b) => a - b),
            resumePhase: bankAuctionResumePhase,
          }
        })(),
    // Preserve the active player's deferred action when an off-turn debtor is eliminated.
    debtContinuation: debtorId === state.current ? null : state.debtContinuation,
    phase: 'debt',
    message: creditor
      ? `${debtor.name} is bankrupt to ${creditor.name}. ${assetSummary}`
      : `${debtor.name} is bankrupt to the bank. ${assetSummary}`,
  })
  const withBankruptcyEvent = recordEvent(bankruptState, { type: 'bankruptcy', debtorId, creditorId, cashTransferred: creditor ? debtor.cash + buildingProceeds : 0, propertyIndices: transferredProperties, jailFreeCardsReturned: creditor ? [] : [...debtor.jailFreeCards] }, debtorId)
  if (endsGame && survivors > 1) {
    // A card that everybody pays for is settled first: the others still owe their share, as far as their cash goes.
    const settled = remainingPayments.reduce<GameState>((next, { debtorId: payer, creditorId: payee, amount }) => {
      const cash = next.players.find((player) => player.id === payer)!.cash
      return { ...chargePayment(next, payer, payee, Math.min(cash, amount)), phase: next.phase }
    }, { ...withBankruptcyEvent, pendingPayments: [] })
    const winner = rankByNetWorth(settled)[0]
    return finishGame(settled, winner, `${debtor.name} is bankrupt. ${winner.name} wins with the highest net worth.`)
  }
  // A player receiving mortgaged property owes the bank 10% interest immediately.
  // The mortgage remains in place; only the interest is charged.
  const transferInterest = creditor
    ? transferredProperties.reduce((total, index) => {
        if (!state.mortgaged.includes(index)) return total
        const space = getSpaces(state)[index]
        return total + (isPurchasable(space) ? mortgageInterestFor(state, space, index) : 0)
      }, 0)
    : 0
  const afterInterest = transferInterest > 0
    ? chargePayment(withBankruptcyEvent, creditor!.id, null, transferInterest, 'mortgage transfer interest')
    : withBankruptcyEvent
  // Preserve queued payments until any unpaid transfer interest is resolved.
  if (afterInterest.debt) return afterInterest
  const next = processPendingPayments(afterInterest)
  return resumeDebtContinuation(next, bankruptState.debtContinuation)
}

/** Transfers money between players through the shared payment flow. */
export function transferMoney(state: GameState, debtorId: number, creditorId: number, amount: number): GameState {
  return chargePayment(state, debtorId, creditorId, amount)
}

/** Check that one participant still owns every asset named in a trade side. */
function hasTradeAssets(state: GameState, playerId: number, assets: TradeAssets): boolean {
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    !player ||
    player.bankrupt ||
    !assets ||
    !Number.isSafeInteger(player.cash) ||
    player.cash < 0 ||
    !Number.isSafeInteger(assets.cash) ||
    assets.cash < 0 ||
    assets.cash > player.cash ||
    !Array.isArray(assets.properties) ||
    !Array.isArray(assets.jailFreeCards) ||
    new Set(assets.properties).size !== assets.properties.length
  ) return false

  for (const index of assets.properties) {
    if (!Number.isSafeInteger(index) || index < 0 || index >= getSpaces(state).length) return false
    const space = getSpaces(state)[index]
    if (!isPurchasable(space) || state.owners[index] !== playerId) return false
    if (space.type === 'property' && getSpaces(state).some((candidate, candidateIndex) =>
      candidate.type === 'property' &&
      candidate.group === space.group &&
      Object.hasOwn(state.buildings, candidateIndex),
    )) return false
  }

  const requestedCards: Record<DeckName, number> = { chance: 0, communityChest: 0 }
  for (const deck of assets.jailFreeCards as readonly DeckName[]) {
    if (deck !== 'chance' && deck !== 'communityChest') return false
    requestedCards[deck]++
  }
  return (['chance', 'communityChest'] as const).every((deck) =>
    player.jailFreeCards.filter((card) => card === deck).length >= requestedCards[deck],
  )
}

/** Validate both sides of a proposed trade without changing the game state. */
export function validateTrade(
  state: GameState,
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
): boolean {
  const proposerIdForPhase = state.phase === 'debt' ? state.debt?.debtorId : state.players[state.current]?.id
  const proposer = proposerIdForPhase === proposerId
    ? state.players.find((player) => player.id === proposerId)
    : undefined
  const recipient = state.players.find((player) => player.id === recipientId)
  const hasAssets = (assets: TradeAssets) => Boolean(
    assets && (assets.cash > 0 || assets.properties?.length > 0 || assets.jailFreeCards?.length > 0),
  )
  return Boolean(
    ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(state.phase) &&
    state.trade === null &&
    (state.phase === 'debt' ? Boolean(state.debt && state.debt.debtorId === proposerId) : !state.debt) &&
    !state.auction &&
    proposer &&
    !proposer.bankrupt &&
    proposer.id === proposerId &&
    recipient &&
    !recipient.bankrupt &&
    recipient.id !== proposerId &&
    (proposer.controller !== 'computer' || (
      (state.computerTradeTracking?.turnPlayerId !== proposerId ||
        (state.computerTradeTracking?.proposalsThisTurn ?? 0) < 2) &&
      !(state.computerTradeTracking?.turnPlayerId === proposerId &&
        state.computerTradeTracking.rejectedOffers.includes(
          getTradeOfferKey(proposerId, recipientId, offer, request),
        ))
    )) &&
    state.players.some((player) => player.id === proposerId) &&
    (hasAssets(offer) || hasAssets(request)) &&
    hasTradeAssets(state, proposerId, offer) &&
    hasTradeAssets(state, recipientId, request) &&
    Number.isSafeInteger(proposer.cash - offer.cash + request.cash) &&
    Number.isSafeInteger(recipient.cash - request.cash + offer.cash),
  )
}

/** Create a pending offer and pause normal play until the recipient responds. */
export function proposeTrade(
  state: GameState,
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
): GameState {
  if (!validateTrade(state, proposerId, recipientId, offer, request)) return state
  const resumePhase = state.phase as TradeResumePhase
  const proposer = state.players.find((player) => player.id === proposerId)!
  const previousTracking = state.computerTradeTracking
  const computerTradeTracking = proposer.controller === 'computer'
    ? {
        turnPlayerId: proposerId,
        proposalsThisTurn: previousTracking?.turnPlayerId === proposerId
          ? previousTracking.proposalsThisTurn + 1
          : 1,
        rejectedOffers: previousTracking?.turnPlayerId === proposerId
          ? previousTracking.rejectedOffers
          : [],
      }
    : previousTracking
  return recordEvent({
    ...state,
    phase: 'trade',
    computerTradeTracking,
    trade: {
      proposerId,
      recipientId,
      offer: {
        cash: offer.cash,
        properties: [...offer.properties],
        jailFreeCards: [...offer.jailFreeCards],
      },
      request: {
        cash: request.cash,
        properties: [...request.properties],
        jailFreeCards: [...request.jailFreeCards],
      },
      resumePhase,
    },
    message: `${state.players.find((player) => player.id === proposerId)!.name} proposed a trade to ${state.players.find((player) => player.id === recipientId)!.name}.`,
  }, { type: 'trade', action: 'proposed', proposerId, recipientId, offer, request }, proposerId)
}

/** Remove the requested number of cards from a player's hand, preserving order. */
function removeTradeCards(cards: readonly DeckName[], removed: readonly DeckName[]): DeckName[] {
  const remaining = [...removed]
  return cards.filter((card) => {
    const index = remaining.indexOf(card)
    if (index < 0) return true
    remaining.splice(index, 1)
    return false
  })
}

/** Accept a pending offer; all assets are revalidated and exchanged atomically. */
export function acceptTrade(state: GameState, recipientId: number, reason?: 'favourable'): GameState {
  const trade = state.trade
  if (
    state.phase !== 'trade' ||
    !trade ||
    trade.recipientId !== recipientId ||
    (trade.resumePhase === 'debt' ? state.debt?.debtorId !== trade.proposerId && state.debt?.debtorId !== trade.recipientId : Boolean(state.debt)) ||
    !hasTradeAssets(state, trade.proposerId, trade.offer) ||
    !hasTradeAssets(state, trade.recipientId, trade.request)
  ) return state

  const players = state.players.map((player) => {
    if (player.id === trade.proposerId) {
      return {
        ...player,
        cash: player.cash - trade.offer.cash + trade.request.cash,
        jailFreeCards: [
          ...removeTradeCards(player.jailFreeCards, trade.offer.jailFreeCards),
          ...trade.request.jailFreeCards,
        ],
      }
    }
    if (player.id === trade.recipientId) {
      return {
        ...player,
        cash: player.cash - trade.request.cash + trade.offer.cash,
        jailFreeCards: [
          ...removeTradeCards(player.jailFreeCards, trade.request.jailFreeCards),
          ...trade.offer.jailFreeCards,
        ],
      }
    }
    return player
  })
  const owners = { ...state.owners }
  for (const index of trade.offer.properties) owners[index] = trade.recipientId
  for (const index of trade.request.properties) owners[index] = trade.proposerId

  const proposer = state.players.find((player) => player.id === trade.proposerId)!
  const recipient = state.players.find((player) => player.id === trade.recipientId)!
  const mortgagePayments = [
    {
      debtorId: trade.recipientId,
      creditorId: null,
      amount: transferInterest(state, trade.offer.properties),
    },
    {
      debtorId: trade.proposerId,
      creditorId: null,
      amount: transferInterest(state, trade.request.properties),
    },
  ].filter((payment) => payment.amount > 0)

  let settled: GameState = {
    ...state,
    players,
    owners,
    phase: trade.resumePhase,
    debtResumePhase: trade.resumePhase === 'debt' ? state.debtResumePhase : trade.resumePhase,
    trade: null,
    pendingPayments: trade.resumePhase === 'debt'
      ? [...state.pendingPayments, ...mortgagePayments]
      : [],
    message: `${recipient.name} accepted ${proposer.name}'s trade.`,
  }
  settled = recordEvent(settled, { type: 'trade', action: 'accepted', proposerId: trade.proposerId, recipientId: trade.recipientId, offer: trade.offer, request: trade.request, reason }, recipientId)
  if (trade.resumePhase === 'debt') {
    return canPayDebt(settled) ? payDebt(settled) : settled
  }
  for (let i = 0; i < mortgagePayments.length; i++) {
    const payment = mortgagePayments[i]
    settled = chargePayment(settled, payment.debtorId, null, payment.amount, 'mortgage transfer interest')
    if (settled.debt) {
      return {
        ...settled,
        pendingPayments: mortgagePayments.slice(i + 1),
        debtResumePhase: trade.resumePhase,
      }
    }
  }
  return {
    ...settled,
    phase: trade.resumePhase,
    debtResumePhase: null,
    pendingPayments: [],
  }
}

/** Reject a pending offer without changing either participant's assets. */
export function rejectTrade(state: GameState, recipientId: number, reason?: 'unfavourable' | 'monopolyRisk'): GameState {
  const trade = state.trade
  if (state.phase !== 'trade' || !trade || trade.recipientId !== recipientId) return state
  const proposer = state.players.find((player) => player.id === trade.proposerId)
  const recipient = state.players.find((player) => player.id === trade.recipientId)
  if (!proposer || !recipient) return state
  const rejectedOffers = proposer.controller === 'computer'
    ? [
        ...(state.computerTradeTracking?.turnPlayerId === proposer.id
          ? state.computerTradeTracking.rejectedOffers
          : []),
        getTradeOfferKey(trade.proposerId, trade.recipientId, trade.offer, trade.request),
      ]
    : state.computerTradeTracking?.rejectedOffers ?? []
  return recordEvent({
    ...state,
    phase: trade.resumePhase,
    trade: null,
    computerTradeTracking: proposer.controller === 'computer'
      ? {
          turnPlayerId: proposer.id,
          proposalsThisTurn: state.computerTradeTracking?.turnPlayerId === proposer.id
            ? state.computerTradeTracking.proposalsThisTurn
            : 1,
          rejectedOffers: [...new Set(rejectedOffers)],
        }
      : state.computerTradeTracking,
    message: `${recipient.name} rejected ${proposer.name}'s trade.`,
  }, { type: 'trade', action: 'rejected', proposerId: trade.proposerId, recipientId: trade.recipientId, reason }, recipientId)
}

/**
 * The game as if the player who answers an offer were on turn, to check a counter-offer by the rules of any other offer;
 * null when nobody can make one.
 */
export function getCounterTable(state: GameState): GameState | null {
  const { trade } = state
  const current = state.players.findIndex((player) => player.id === trade?.recipientId)
  if (state.phase !== 'trade' || !trade || trade.answer || state.players[current]?.controller === 'computer') return null
  return { ...state, phase: 'endTurn', trade: null, debt: null, current }
}

/**
 * The sum a computer has offered itself for these goods, or for fewer of them; below zero what it asked for. A
 * counter-offer that pays it at least that much is a yes to its own words. Null when it has named no such sum.
 */
export function getOwnTerms(state: GameState, offer: TradeAssets, request: TradeAssets): number | null {
  const { trade } = state
  if (!trade || state.players.find((player) => player.id === trade.proposerId)?.controller !== 'computer') return null
  const within = <T,>(part: readonly T[], whole: readonly T[]) =>
    part.every((item) => part.filter((other) => other === item).length <= whole.filter((other) => other === item).length)
  const goodsWithin = (part: TradeAssets, whole: TradeAssets) => within(part.properties, whole.properties) && within(part.jailFreeCards, whole.jailFreeCards)
  if (!goodsWithin(request, trade.offer) || !goodsWithin(trade.request, offer)) return null
  // A mortgaged space on top costs it the interest at once.
  if (offer.properties.some((index) => !trade.request.properties.includes(index) && state.mortgaged.includes(index))) return null
  return trade.offer.cash - trade.request.cash
}

/** Answers an offer with another one: the first is rejected, and its proposer decides on the new one. The same terms accept it. */
export function counterTrade(state: GameState, offer: TradeAssets, request: TradeAssets): GameState {
  const { trade } = state
  const table = getCounterTable(state)
  if (!trade || !table) return state
  const { proposerId: partnerId, recipientId: playerId, resumePhase } = trade
  if (!validateTrade(table, playerId, partnerId, offer, request)) return state
  if (getTradeOfferKey(playerId, partnerId, offer, request) === getTradeOfferKey(playerId, partnerId, trade.request, trade.offer)) return acceptTrade(state, playerId)
  const name = (id: number) => state.players.find((player) => player.id === id)!.name
  const copy = (assets: TradeAssets): TradeAssets => ({ cash: assets.cash, properties: [...assets.properties], jailFreeCards: [...assets.jailFreeCards] })
  const ownTerms = getOwnTerms(state, offer, request)
  if (ownTerms !== null && request.cash - offer.cash <= ownTerms) return acceptTrade({ ...state, trade: { ...trade, offer: copy(request), request: copy(offer) } }, playerId)
  return recordEvent({
    ...rejectTrade(state, playerId),
    phase: 'trade',
    trade: { proposerId: playerId, recipientId: partnerId, offer: copy(offer), request: copy(request), resumePhase },
    message: `${name(playerId)} made a counter-offer to ${name(partnerId)}.`,
  }, { type: 'trade', action: 'proposed', proposerId: playerId, recipientId: partnerId, offer, request }, playerId)
}

/** Charges rent through the shared payment flow. */
export function payRent(state: GameState, debtorId: number, creditorId: number, amount: number): GameState {
  return chargePayment(state, debtorId, creditorId, amount, 'rent')
}
/**
 * Start an auction for the active player's unowned purchasable space.
 * Participants are snapshotted in clockwise order beginning with the active
 * player, so the declining buyer is included and bankrupt players are omitted.
 */
export function startAuction(state: GameState, propertyIndex = state.players[state.current]?.position): GameState {
  if (
    state.bankAuctionQueue ||
    state.phase !== 'decision' ||
    !Number.isInteger(propertyIndex) ||
    propertyIndex === undefined ||
    propertyIndex < 0 ||
    propertyIndex >= getSpaces(state).length
  ) return state

  const space = getSpaces(state)[propertyIndex]
  const activePlayer = state.players[state.current]
  if (
    !activePlayer ||
    activePlayer.bankrupt ||
    propertyIndex !== activePlayer.position ||
    !isPurchasable(space) ||
    state.owners[propertyIndex] !== undefined
  ) return state

  const participants = [
    ...state.players.slice(state.current),
    ...state.players.slice(0, state.current),
  ]
    .filter((player) => !player.bankrupt)
    .map((player) => ({ playerId: player.id, status: 'active' as const }))
  if (participants.length === 0) return state

  const auction: NonNullable<GameState['auction']> = {
    propertyIndex,
    participants,
    turnOrder: participants.map(({ playerId }) => playerId),
    currentBidderId: participants[0].playerId,
    currentBid: 0,
    highestBidderId: null,
  }
  const readyAuction = advanceAuction(
    auction,
    state.players,
    participants[participants.length - 1].playerId,
  )
  const started: GameState = {
    ...state,
    phase: 'auction',
    auction: readyAuction,
    message: readyAuction.currentBidderId === null
      ? `Auction for ${space.name} started, but no player can make a valid bid.`
      : `Auction for ${space.name} started. ${state.players.find((player) => player.id === readyAuction.currentBidderId)?.name} bids first.`,
  }
  const auctionStarted = recordEvent(started, { type: 'auction', action: 'started', propertyIndex }, null)
  return readyAuction.currentBidderId === null ? finishAuction(auctionStarted) : auctionStarted
}

/**
 * Select the next participant who can make a strictly higher offer.
 * Participants without enough cash are automatically marked as dropped.
 * The current leader keeps their standing offer and is not asked to outbid it.
 */
function advanceAuction(
  auction: NonNullable<GameState['auction']>,
  players: GameState['players'],
  afterPlayerId: number,
): NonNullable<GameState['auction']> {
  const start = auction.turnOrder.indexOf(afterPlayerId)
  if (start < 0) return { ...auction, currentBidderId: null }

  const participants = auction.participants.map((participant) => ({ ...participant }))
  let currentBidderId: number | null = null

  for (let offset = 1; offset <= auction.turnOrder.length; offset++) {
    const candidateId = auction.turnOrder[(start + offset) % auction.turnOrder.length]
    const participantIndex = participants.findIndex((participant) => participant.playerId === candidateId)
    if (participantIndex < 0 || participants[participantIndex].status !== 'active') continue
    if (candidateId === auction.highestBidderId) continue

    const player = players.find((candidate) => candidate.id === candidateId)
    if (!player || player.bankrupt || !Number.isFinite(player.cash) || player.cash <= auction.currentBid) {
      participants[participantIndex] = { ...participants[participantIndex], status: 'dropped' }
      continue
    }

    currentBidderId = candidateId
    break
  }

  return { ...auction, participants, currentBidderId }
}

/**
 * Complete an auction once no further participant can respond. The winning
 * offer is charged exactly once and ownership is assigned atomically; with no
 * valid offer the property remains unowned by any player (the bank owns it).
 */
function finishAuction(state: GameState): GameState {
  const auction = state.auction
  if (state.phase !== 'auction' || !auction || auction.currentBidderId !== null) return state

  const property = getSpaces(state)[auction.propertyIndex]
  const winner = auction.highestBidderId === null
    ? undefined
    : state.players.find((player) => player.id === auction.highestBidderId)
  const validWinner = winner &&
    !winner.bankrupt &&
    Number.isSafeInteger(auction.currentBid) &&
    auction.currentBid > 0 &&
    Number.isFinite(winner.cash) &&
    winner.cash >= auction.currentBid &&
    isPurchasable(property) &&
    state.owners[auction.propertyIndex] === undefined

  if (validWinner) {
    const awarded = settle({
      ...state,
      players: updatePlayer(state, winner.id, { cash: winner.cash - auction.currentBid }),
      owners: { ...state.owners, [auction.propertyIndex]: winner.id },
      auction: null,
      message: `${winner.name} won ${property.name} at auction for ${auction.currentBid}.`,
    })
    const won = recordEvent(awarded, { type: 'auction', action: 'won', propertyIndex: auction.propertyIndex, bidderId: winner.id, amount: auction.currentBid }, winner.id)
    const mortgageInterestDue = state.mortgaged.includes(auction.propertyIndex)
      ? mortgageInterestFor(state, property, auction.propertyIndex)
      : 0
    const charged = mortgageInterestDue > 0
      ? chargePayment(won, winner.id, null, mortgageInterestDue, 'mortgage transfer interest')
      : won
    // After the debt the bank goes on with its next auction, or with the turn that its queue remembers.
    return charged.debt ? { ...charged, debtResumePhase: 'endTurn' } : startNextBankAuction(charged)
  }

  const ended = recordEvent(settle({
    ...state,
    auction: null,
    // The bank keeps the property free of any mortgage it carried from a bankrupt owner.
    mortgaged: state.mortgaged.filter((index) => index !== auction.propertyIndex),
    message: `No valid bids for ${property.name}; it remains owned by the bank.`,
  }), { type: 'auction', action: 'endedWithoutSale', propertyIndex: auction.propertyIndex }, null)
  return startNextBankAuction(ended)
}

/** Submit a strictly higher whole-dollar bid during the bidder's turn. */
export function placeAuctionBid(state: GameState, playerId: number, amount: number): GameState {
  const auction = state.auction
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    state.phase !== 'auction' ||
    !auction ||
    auction.currentBidderId !== playerId ||
    !player ||
    player.bankrupt ||
    !Number.isFinite(player.cash) ||
    !Number.isSafeInteger(amount) ||
    amount <= auction.currentBid ||
    amount <= 0 ||
    amount > player.cash ||
    !auction.participants.some((participant) =>
      participant.playerId === playerId && participant.status === 'active',
    )
  ) return state

  const nextAuction: NonNullable<GameState['auction']> = {
    ...auction,
    currentBid: amount,
    highestBidderId: playerId,
  }
  const readyAuction = advanceAuction(nextAuction, state.players, playerId)
  const updated = {
    ...state,
    auction: readyAuction,
    message: `${player.name} bids ${amount}.`,
  }
  const withBid = recordEvent(updated, { type: 'auction', action: 'bid', propertyIndex: auction.propertyIndex, bidderId: playerId, amount }, playerId)
  return readyAuction.currentBidderId === null ? finishAuction(withBid) : withBid
}

/** Permanently withdraw the current participant from the auction. */
export function dropOutOfAuction(state: GameState, playerId: number): GameState {
  const auction = state.auction
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (
    state.phase !== 'auction' ||
    !auction ||
    auction.currentBidderId !== playerId ||
    !player ||
    player.bankrupt ||
    !auction.participants.some((participant) =>
      participant.playerId === playerId && participant.status === 'active',
    )
  ) return state

  const participants = auction.participants.map((participant) =>
    participant.playerId === playerId ? { ...participant, status: 'dropped' as const } : participant,
  )
  const nextAuction = advanceAuction({ ...auction, participants }, state.players, playerId)
  const updated = {
    ...state,
    auction: nextAuction,
    message: `${player.name} dropped out of the auction.`,
  }
  const withPass = recordEvent(updated, { type: 'auction', action: 'passed', propertyIndex: auction.propertyIndex, bidderId: playerId }, playerId)
  return nextAuction.currentBidderId === null ? finishAuction(withPass) : withPass
}

/** The price or the bail that the player on turn decides on; null when there is nothing to pay for. */
export function getDecisionCost(state: GameState): number | null {
  if (state.phase === 'jail') return getEditionForState(state).economy.jailBail
  return state.phase === 'decision' ? getPrice(state, state.players[state.current].position) : null
}

/** What the player lacks for the purchase or the bail in front of them; null when they can pay or have to decide nothing. */
export function missingMoney(game: GameState): number | null {
  const cost = getDecisionCost(game)
  const player = game.players[game.current]
  return cost !== null && player.cash < cost ? cost - player.cash : null
}

/** True when mortgages and sold buildings would bring in what is missing. The rules themselves are asked, step by step. */
export function canRaiseMissing(game: GameState): boolean {
  if (missingMoney(game) === null) return false
  let state = game
  for (let before: GameState | null = null; before !== state;) {
    before = state
    for (const index of ownedBy(state.owners, state.players[state.current].id)) {
      if (missingMoney(state) === null) return true
      state = mortgageProperty(sellColour(state, index), index)
    }
  }
  return missingMoney(state) === null
}

export function canBuy(state: GameState): boolean {
  if (state.phase === 'gameOver' || state.phase !== 'decision') return false
  const player = state.players[state.current]
  const space = getSpaces(state)[player.position]
  return isPurchasable(space) && state.owners[player.position] === undefined && player.cash >= getPrice(state, player.position)
}

export function buy(state: GameState): GameState {
  if (state.phase !== 'decision') return state
  const player = state.players[state.current]
  const candidate = getSpaces(state)[player.position]
  if (!isPurchasable(candidate) || state.owners[player.position] !== undefined) return state
  if (player.cash < getPrice(state, player.position)) return hasRule(state, 'noAuctions') ? leaveWithBank(state, player.position, true) : startAuction(state, player.position)
  const space = candidate
  return settle(recordEvent({
    ...state,
    players: updatePlayer(state, player.id, { cash: player.cash - getPrice(state, player.position) }),
    owners: { ...state.owners, [player.position]: player.id },
    message: `${player.name} bought ${space.name} for ${getPrice(state, player.position)}.`,
  }, { type: 'propertyPurchased', propertyIndex: player.position, price: getPrice(state, player.position) }, player.id))
}

/** Without auctions a space nobody bought stays with the bank and the turn goes on. */
function leaveWithBank(state: GameState, propertyIndex: number, cannotAfford = false): GameState {
  return settle(recordEvent(state, { type: 'purchaseDeclined', propertyIndex, ...(cannotAfford ? { cannotAfford } : {}) }))
}

export function pass(state: GameState): GameState {
  if (state.phase === 'gameOver' || state.phase !== 'decision') return state
  const player = state.players[state.current]
  // A person could have raised the money; a computer that passes without it has nothing to decline.
  const cannotAfford = player.controller === 'computer' && !canBuy(state)
  if (cannotAfford && !hasRule(state, 'noAuctions')) return startAuction({ ...state, message: `${player.name} cannot afford ${getSpaces(state)[player.position].name}; auction starts.` }, player.position)
  if (hasRule(state, 'noAuctions')) return leaveWithBank({ ...state, message: `${player.name} passed on ${getSpaces(state)[player.position].name}.` }, player.position, cannotAfford)
  const declined = recordEvent(state, { type: 'purchaseDeclined', propertyIndex: player.position }, player.id)
  return startAuction({
    ...declined,
    message: `${player.name} passed on ${getSpaces(state)[player.position].name}; auction starts.`,
  }, player.position)
}

export function endTurn(state: GameState): GameState {
  if (state.phase === 'gameOver' || state.phase !== 'endTurn') return state
  const finished = finishIfOnePlayerRemains(state)
  if (finished.phase === 'gameOver') return finished
  const activePlayers = state.players.filter((player) => !player.bankrupt)
  if (activePlayers.length === 0) return state
  let current = state.current
  do {
    current = (current + 1) % state.players.length
  } while (state.players[current].bankrupt)
  const next = state.players[current]
  const round = roundAfterTurn(state, current)
  const { worthHistory } = withWorthOfRound(state, { ...state, round })
  const ended = finishIfRoundLimitPassed({ ...state, round, worthHistory, phase: 'roll' })
  if (ended.phase === 'gameOver') return ended
  return recordEvent({
    ...state,
    round,
    worthHistory,
    current,
    computerTradeTracking: { turnPlayerId: next.id, proposalsThisTurn: 0, rejectedOffers: [] },
    phase: next.inJail ? 'jail' : 'roll',
    dice: null,
    lastCard: null,
    doublesCount: 0,
    message: next.inJail
      ? `${next.name} is in Jail: pay ${getEditionForState(state).economy.jailBail} bail or try to roll doubles.`
      : `${next.name} to roll.`,
  }, { type: 'turnEnded', nextPlayerId: next.id, phase: next.inJail ? 'jail' : 'roll' }, state.players[state.current].id)
}
