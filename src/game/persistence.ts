import { SPACES } from '../board/spaces'
import { CARDS } from './cards'
import type {
  AuctionState,
  BankAuctionQueue,
  Deck,
  DeckName,
  GameState,
  Phase,
  Player,
  TradeAssets,
  TradeState,
} from './state'

export const GAME_SAVE_KEY = 'monopoly.game.save'
export const GAME_SAVE_VERSION = 1

type SaveEnvelope = {
  version: number
  game: GameState
}

export type GameSaveReadResult =
  | { status: 'loaded'; game: GameState }
  | { status: 'missing' | 'invalid' | 'unsupported-version' | 'unavailable' }

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const phases: readonly Phase[] = [
  'debt', 'auction', 'trade', 'jail', 'roll', 'decision', 'endTurn', 'gameOver',
]
const resumePhases: readonly Phase[] = ['jail', 'roll', 'decision', 'endTurn', 'gameOver']
const deckNames: readonly DeckName[] = ['chance', 'communityChest']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInteger(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max
}

function isId(value: unknown, players: readonly Player[]): value is number {
  return isInteger(value, 0, players.length - 1) && players.some((player) => player.id === value)
}

function isUniqueIntegerArray(value: unknown, min: number, max: number): value is number[] {
  return Array.isArray(value) &&
    value.every((item) => isInteger(item, min, max)) &&
    new Set(value).size === value.length
}

function isDeckName(value: unknown): value is DeckName {
  return deckNames.includes(value as DeckName)
}

function isPlayer(value: unknown, index: number): value is Player {
  if (!isRecord(value)) return false
  return value.id === index &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isInteger(value.cash) &&
    isInteger(value.position, 0, SPACES.length - 1) &&
    typeof value.color === 'string' &&
    typeof value.inJail === 'boolean' &&
    isInteger(value.jailAttempts, 0, 3) &&
    typeof value.bankrupt === 'boolean' &&
    Array.isArray(value.jailFreeCards) &&
    value.jailFreeCards.every(isDeckName)
}

function isDeck(value: unknown, deckName: DeckName): value is Deck {
  if (!isRecord(value) || !Array.isArray(value.draw) || !Array.isArray(value.discard)) return false
  const cards = [...value.draw, ...value.discard]
  const count = CARDS[deckName].length
  return cards.length === count &&
    cards.every((id) => isInteger(id, 0, count - 1)) &&
    new Set(cards).size === count
}

function isAssets(value: unknown, players: readonly Player[]): value is TradeAssets {
  if (!isRecord(value)) return false
  return isInteger(value.cash) &&
    isUniqueIntegerArray(value.properties, 0, SPACES.length - 1) &&
    value.properties.every((index) => {
      const space = SPACES[index]
      return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
    }) &&
    Array.isArray(value.jailFreeCards) &&
    value.jailFreeCards.every(isDeckName) &&
    players.length > 0
}

function isAuction(value: unknown, players: readonly Player[]): value is AuctionState {
  if (!isRecord(value) || !isInteger(value.propertyIndex, 0, SPACES.length - 1)) return false
  const space = SPACES[value.propertyIndex]
  if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return false
  if (
    !Array.isArray(value.participants) ||
    !value.participants.every((participant) =>
      isRecord(participant) &&
      isId(participant.playerId, players) &&
      (participant.status === 'active' || participant.status === 'dropped'),
    ) ||
    !Array.isArray(value.turnOrder) ||
    !value.turnOrder.every((id) => isId(id, players)) ||
    new Set(value.turnOrder).size !== value.turnOrder.length ||
    value.participants.length !== value.turnOrder.length ||
    !value.participants.every((participant, index) => participant.playerId === value.turnOrder[index]) ||
    !(value.currentBidderId === null || isId(value.currentBidderId, players)) ||
    !isInteger(value.currentBid) ||
    !(value.highestBidderId === null || isId(value.highestBidderId, players))
  ) return false
  return value.currentBid === 0
    ? value.highestBidderId === null
    : value.currentBid > 0 && value.highestBidderId !== null
}

function isTrade(value: unknown, players: readonly Player[]): value is TradeState {
  return isRecord(value) &&
    isId(value.proposerId, players) &&
    isId(value.recipientId, players) &&
    value.proposerId !== value.recipientId &&
    isAssets(value.offer, players) &&
    isAssets(value.request, players) &&
    resumePhases.includes(value.resumePhase) ||
    (isRecord(value) &&
      isId(value.proposerId, players) &&
      isId(value.recipientId, players) &&
      value.proposerId !== value.recipientId &&
      isAssets(value.offer, players) &&
      isAssets(value.request, players) &&
      value.resumePhase === 'debt')
}

function isBankAuctionQueue(value: unknown): value is BankAuctionQueue {
  return isRecord(value) &&
    isUniqueIntegerArray(value.propertyIndices, 0, SPACES.length - 1) &&
    value.propertyIndices.every((index) => {
      const space = SPACES[index]
      return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
    }) &&
    resumePhases.includes(value.resumePhase as Phase)
}

function isGameState(value: unknown): value is GameState {
  if (!isRecord(value)) return false
  const players = value.players
  if (
    !Array.isArray(players) ||
    players.length < 2 ||
    players.length > 4 ||
    !players.every(isPlayer) ||
    !isInteger(value.current, 0, players.length - 1) ||
    !phases.includes(value.phase as Phase) ||
    !(value.winnerId === null || isId(value.winnerId, players)) ||
    !isRecord(value.owners) ||
    !isRecord(value.buildings) ||
    !Array.isArray(value.mortgaged) ||
    !isUniqueIntegerArray(value.mortgaged, 0, SPACES.length - 1) ||
    !(value.debt === null || (
      isRecord(value.debt) &&
      isId(value.debt.debtorId, players) &&
      (value.debt.creditorId === null || isId(value.debt.creditorId, players)) &&
      value.debt.creditorId !== value.debt.debtorId &&
      isInteger(value.debt.amount, 1)
    )) ||
    !(value.debtResumePhase === null || resumePhases.includes(value.debtResumePhase as Phase)) ||
    !Array.isArray(value.pendingPayments) ||
    !value.pendingPayments.every((payment) =>
      isRecord(payment) &&
      isId(payment.debtorId, players) &&
      (payment.creditorId === null || isId(payment.creditorId, players)) &&
      payment.creditorId !== payment.debtorId &&
      isInteger(payment.amount, 1),
    ) ||
    !(value.debtContinuation === null || (
      isRecord(value.debtContinuation) &&
      value.debtContinuation.type === 'jailBail' &&
      Array.isArray(value.debtContinuation.dice) &&
      value.debtContinuation.dice.length === 2 &&
      value.debtContinuation.dice.every((die) => isInteger(die, 1, 6))
    )) ||
    !isRecord(value.decks) ||
    !isDeck(value.decks.chance, 'chance') ||
    !isDeck(value.decks.communityChest, 'communityChest') ||
    !isInteger(value.randomState, 0, 0xffffffff) ||
    !(value.lastCard === null || (
      isRecord(value.lastCard) &&
      isDeckName(value.lastCard.deck) &&
      typeof value.lastCard.text === 'string' &&
      typeof value.lastCard.outcome === 'string'
    )) ||
    !(value.dice === null || (
      Array.isArray(value.dice) &&
      value.dice.length === 2 &&
      value.dice.every((die) => isInteger(die, 1, 6))
    )) ||
    !isInteger(value.doublesCount, 0, 2) ||
    typeof value.message !== 'string'
  ) return false

  if (value.bankruptcyOrder !== undefined &&
    (!isUniqueIntegerArray(value.bankruptcyOrder, 0, players.length - 1) ||
      !value.bankruptcyOrder.every((id) => players[id].bankrupt))) return false

  for (const [rawIndex, ownerId] of Object.entries(value.owners)) {
    const index = Number(rawIndex)
    const space = SPACES[index]
    if (
      !/^(0|[1-9]\d*)$/.test(rawIndex) ||
      !isInteger(index, 0, SPACES.length - 1) ||
      (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') ||
      !isId(ownerId, players) ||
      players[ownerId].bankrupt
    ) return false
  }

  for (const [rawIndex, development] of Object.entries(value.buildings)) {
    const index = Number(rawIndex)
    if (
      !/^(0|[1-9]\d*)$/.test(rawIndex) ||
      !isInteger(index, 0, SPACES.length - 1) ||
      SPACES[index].type !== 'property' ||
      !isInteger(development, 1, 4) && development !== 'hotel' ||
      value.owners[index] === undefined
    ) return false
  }

  if (!value.mortgaged.every((index) => {
    const space = SPACES[index]
    return (space.type === 'property' || space.type === 'railroad' || space.type === 'utility') &&
      value.owners[index] !== undefined
  })) return false

  if (value.auction !== null && !isAuction(value.auction, players)) return false
  if (value.trade !== null && !isTrade(value.trade, players)) return false
  if (value.bankAuctionQueue !== null && !isBankAuctionQueue(value.bankAuctionQueue)) return false
  if (value.phase === 'auction' !== (value.auction !== null)) return false
  if (value.phase === 'trade' !== (value.trade !== null)) return false
  if (value.phase === 'debt' && value.debt === null) return false
  if (value.phase === 'gameOver' && value.winnerId === null) return false
  if (value.bankruptcySummary !== null && !(
    isRecord(value.bankruptcySummary) &&
    typeof value.bankruptcySummary.debtorName === 'string' &&
    (value.bankruptcySummary.creditorName === null || typeof value.bankruptcySummary.creditorName === 'string') &&
    isInteger(value.bankruptcySummary.cash) &&
    Array.isArray(value.bankruptcySummary.properties) &&
    value.bankruptcySummary.properties.every((name) => typeof name === 'string') &&
    isInteger(value.bankruptcySummary.buildingProceeds) &&
    Array.isArray(value.bankruptcySummary.jailFreeCards) &&
    value.bankruptcySummary.jailFreeCards.every(isDeckName)
  )) return false

  return true
}

/** Validate an untrusted GameState without mutating it. */
export function validateGameState(value: unknown): value is GameState {
  return isGameState(value)
}

/** Persist the complete game snapshot. Returns false if validation or storage fails. */
export function saveGame(game: GameState, storage?: StorageLike): boolean {
  if (!validateGameState(game)) return false
  try {
    const target = storage ?? window.localStorage
    const envelope: SaveEnvelope = { version: GAME_SAVE_VERSION, game }
    target.setItem(GAME_SAVE_KEY, JSON.stringify(envelope))
    return true
  } catch {
    return false
  }
}

/** Read and validate a save; unsupported schema versions are distinguished from corrupt data. */
export function readGameSave(storage?: StorageLike): GameSaveReadResult {
  try {
    const target = storage ?? window.localStorage
    const raw = target.getItem(GAME_SAVE_KEY)
    if (raw === null) return { status: 'missing' }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { status: 'invalid' }
    }

    if (!isRecord(parsed) || !isInteger(parsed.version, 1)) return { status: 'invalid' }
    if (parsed.version !== GAME_SAVE_VERSION) return { status: 'unsupported-version' }
    if (!validateGameState(parsed.game)) return { status: 'invalid' }
    return { status: 'loaded', game: parsed.game }
  } catch {
    return { status: 'unavailable' }
  }
}

/** Remove the current save. Returns false if storage is unavailable or removal fails. */
export function removeGameSave(storage?: StorageLike): boolean {
  try {
    const target = storage ?? window.localStorage
    target.removeItem(GAME_SAVE_KEY)
    return true
  } catch {
    return false
  }
}
