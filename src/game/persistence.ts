import { MAX_PLAYERS } from './rules'
import { readHouseRules } from './houseRules'
import { isPiece } from './pieces'
import { DEFAULT_EDITION_ID, isEditionId } from '../editions'
import { SPACES } from '../board/spaces'
import { CARDS } from './cards'
import type { GameEvent, GameEventHistory } from './events'
import type {
  AuctionState,
  BankAuctionQueue,
  Deck,
  DeckName,
  ComputerTradeTracking,
  GameState,
  Phase,
  Player,
  TradeAssets,
  TradeState,
} from './state'

export const GAME_SAVE_KEY = 'monopoly.game.save'
export const GAME_SAVE_VERSION = 2

type SaveEnvelope = {
  version: number
  appVersion: string
  /** When the game was opened from a file, which may take it back to an earlier moment on purpose. */
  opened?: number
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
const bankAuctionResumePhases: readonly Phase[] = ['jail', 'roll', 'decision', 'endTurn']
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

function isUniqueDeckNameArray(value: unknown): value is DeckName[] {
  return Array.isArray(value) &&
    value.every(isDeckName) &&
    new Set(value).size === value.length
}

function isPlayer(value: unknown, index: number): value is Player {
  if (!isRecord(value)) return false
  const jailPosition = SPACES.findIndex((space) => space.type === 'corner' && space.kind === 'jail')
  return value.id === index &&
    (value.controller === 'human' || value.controller === 'computer') &&
    (value.controller === 'human' ? value.difficulty === null : ['easy', 'normal', 'hard'].includes(value.difficulty as string)) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    isInteger(value.cash) &&
    (value.bankrupt ? value.position === -1 : isInteger(value.position, 0, SPACES.length - 1)) &&
    typeof value.color === 'string' &&
    (value.piece === undefined || isPiece(value.piece)) &&
    (value.lapped === undefined || value.lapped === true) &&
    typeof value.inJail === 'boolean' &&
    (value.inJail ? value.position === jailPosition : value.jailAttempts === 0) &&
    isInteger(value.jailAttempts, 0, 3) &&
    typeof value.bankrupt === 'boolean' &&
    (!value.bankrupt || !value.inJail) &&
    Array.isArray(value.jailFreeCards) &&
    value.jailFreeCards.every(isDeckName) &&
    new Set(value.jailFreeCards).size === value.jailFreeCards.length &&
    (!value.bankrupt || value.cash === 0)
}

function isDeck(value: unknown, deckName: DeckName, players: readonly Player[]): value is Deck {
  if (!isRecord(value) || !Array.isArray(value.draw) || !Array.isArray(value.discard)) return false
  const heldCardId = CARDS[deckName].findIndex((card) => card.effect.type === 'jailFree')
  const heldCards = players.filter((player) => player.jailFreeCards.includes(deckName)).map(() => heldCardId)
  const cards = [...value.draw, ...value.discard, ...heldCards]
  const count = CARDS[deckName].length
  return heldCardId >= 0 &&
    cards.length === count &&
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
    isUniqueDeckNameArray(value.jailFreeCards) &&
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
    !value.participants.every((participant, index) => participant.playerId === (value.turnOrder as unknown[])[index]) ||
    !(value.currentBidderId === null || isId(value.currentBidderId, players)) ||
    !isInteger(value.currentBid) ||
    !(value.highestBidderId === null || isId(value.highestBidderId, players))
  ) return false
  return value.currentBid === 0
    ? value.highestBidderId === null
    : value.currentBid > 0 && value.highestBidderId !== null
}

function isComputerTradeTracking(value: unknown, players: readonly Player[]): value is ComputerTradeTracking {
  return isRecord(value) &&
    isId(value.turnPlayerId, players) &&
    isInteger(value.proposalsThisTurn, 0, 2) &&
    Array.isArray(value.rejectedOffers) &&
    value.rejectedOffers.every((key) => typeof key === 'string' && key.length > 0) &&
    new Set(value.rejectedOffers).size === value.rejectedOffers.length
}

function isTrade(value: unknown, players: readonly Player[]): value is TradeState {
  return isRecord(value) &&
    isId(value.proposerId, players) &&
    isId(value.recipientId, players) &&
    value.proposerId !== value.recipientId &&
    isAssets(value.offer, players) &&
    isAssets(value.request, players) &&
    (value.answer === undefined || value.answer === 'lastWord') &&
    (resumePhases.includes(value.resumePhase as Phase) || value.resumePhase === 'debt')
}

function isBankAuctionQueue(value: unknown): value is BankAuctionQueue {
  return isRecord(value) &&
    isUniqueIntegerArray(value.propertyIndices, 0, SPACES.length - 1) &&
    value.propertyIndices.every((index) => {
      const space = SPACES[index]
      return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
    }) &&
    bankAuctionResumePhases.includes(value.resumePhase as Phase)
}


function isGameEvent(value: unknown, players: readonly Player[]): value is GameEvent {
  if (!isRecord(value) ||
    !isInteger(value.id, 1) ||
    !isInteger(value.turn, 1) ||
    !(value.actorId === null || isId(value.actorId, players)) ||
    typeof value.type !== 'string') return false

  const boardIndex = (index: unknown) => isInteger(index, 0, SPACES.length - 1)
  const propertyIndex = (index: unknown) => boardIndex(index) &&
    ['property', 'railroad', 'utility'].includes(SPACES[index as number].type)
  const amount = (candidate: unknown) => isInteger(candidate)
  const dice = (candidate: unknown) => Array.isArray(candidate) &&
    candidate.length === 2 && candidate.every((die) => isInteger(die, 1, 6))
  switch (value.type) {
    case 'gameStarted':
      return Array.isArray(value.playerIds) && value.playerIds.length === players.length &&
        value.playerIds.every((id) => isId(id, players)) &&
        new Set(value.playerIds).size === value.playerIds.length &&
        (value.opening === undefined || (isRecord(value.opening) && isId(value.opening.playerId, players) && isInteger(value.opening.total, 2, 12))) &&
        (value.headStart === undefined || (Array.isArray(value.headStart) && value.headStart.every((id) => isId(id, players))))
    case 'propertiesDealt':
      return isUniqueIntegerArray(value.propertyIndices, 0, SPACES.length - 1) && value.propertyIndices.every(propertyIndex)
    case 'diceRolled':
      return dice(value.dice) && value.total === (value.dice as [number, number])[0] + (value.dice as [number, number])[1] &&
        value.doubles === ((value.dice as [number, number])[0] === (value.dice as [number, number])[1]) &&
        (value.context === 'turn' || value.context === 'jail')
    case 'playerMoved':
      return isInteger(value.from, 0, SPACES.length - 1) &&
        isInteger(value.to, 0, SPACES.length - 1) &&
        // Negative steps record a backward card move (Go back 3 spaces).
        isInteger(value.steps, -(SPACES.length - 1), SPACES.length - 1) &&
        typeof value.viaCard === 'boolean' && typeof value.passedGo === 'boolean' &&
        amount(value.salary)
    case 'propertyPurchased':
      return propertyIndex(value.propertyIndex) && amount(value.price)
    case 'purchaseDeclined':
      return propertyIndex(value.propertyIndex) && [value.cannotAfford, value.firstLap].every((reason) => reason === undefined || reason === true)
    case 'rentWaived':
      return propertyIndex(value.propertyIndex) && isId(value.ownerId, players)
    case 'rentPaid':
      return propertyIndex(value.propertyIndex) && isId(value.debtorId, players) &&
        isId(value.creditorId, players) && value.debtorId !== value.creditorId &&
        amount(value.amount) && amount(value.paid) && amount(value.unpaid) &&
        value.paid + value.unpaid === value.amount
    case 'cashCollected':
      return (value.reason === 'card' || value.reason === 'parking' || value.reason === 'other') && amount(value.amount)
    case 'payment':
      return ['tax', 'card', 'bail', 'repair', 'other'].includes(value.reason as string) &&
        isId(value.debtorId, players) &&
        (value.creditorId === null || isId(value.creditorId, players)) &&
        amount(value.amount) && amount(value.paid) && amount(value.unpaid) &&
        value.paid + value.unpaid === value.amount
    case 'taxPaid':
      return boardIndex(value.propertyIndex) &&
        (value.tax === 'income' || value.tax === 'luxury') &&
        amount(value.amount) && amount(value.paid) && amount(value.unpaid) &&
        value.paid + value.unpaid === value.amount
    case 'cardDrawn':
      return isDeckName(value.deck) && isInteger(value.cardId, 0, CARDS[value.deck].length - 1)
    case 'jail':
      return ['sent', 'attemptFailed', 'releasedByDoubles', 'releasedByCard', 'releasedByBail'].includes(value.action as string) &&
        ['goToJail', 'threeDoubles', 'card', 'bail', 'doubles'].includes(value.reason as string) &&
        (value.attempt === undefined || isInteger(value.attempt, 1, 3)) &&
        (value.dice === undefined || dice(value.dice)) &&
        (value.amount === undefined || amount(value.amount))
    case 'auction':
      return ['started', 'bid', 'passed', 'won', 'endedWithoutSale'].includes(value.action as string) &&
        propertyIndex(value.propertyIndex) &&
        (value.bidderId === undefined || isId(value.bidderId, players)) &&
        (value.amount === undefined || isInteger(value.amount, 1))
    case 'trade':
      return ['proposed', 'accepted', 'rejected'].includes(value.action as string) &&
        isId(value.proposerId, players) && isId(value.recipientId, players) &&
        value.proposerId !== value.recipientId &&
        (value.offer === undefined || isAssets(value.offer, players)) &&
        (value.request === undefined || isAssets(value.request, players))
    case 'debt':
      return ['incurred', 'settled', 'bankrupt'].includes(value.action as string) &&
        isId(value.debtorId, players) &&
        (value.creditorId === null || isId(value.creditorId, players)) &&
        amount(value.amount) && (value.paid === undefined || amount(value.paid))
    case 'bankruptcy':
      return isId(value.debtorId, players) &&
        (value.creditorId === null || isId(value.creditorId, players)) &&
        value.debtorId !== value.creditorId && amount(value.cashTransferred) &&
        isUniqueIntegerArray(value.propertyIndices, 0, SPACES.length - 1) &&
        value.propertyIndices.every(propertyIndex) &&
        isUniqueDeckNameArray(value.jailFreeCardsReturned)
    case 'propertyFinancing':
      return (value.action === 'mortgaged' || value.action === 'unmortgaged') &&
        propertyIndex(value.propertyIndex) && amount(value.amount)
    case 'buildingChanged':
      return ['builtHouse', 'builtHotel', 'soldBuilding'].includes(value.action as string) &&
        propertyIndex(value.propertyIndex) &&
        (value.previousLevel === null || value.previousLevel === 'hotel' || isInteger(value.previousLevel, 1, 4)) &&
        (value.nextLevel === null || value.nextLevel === 'hotel' || isInteger(value.nextLevel, 1, 4)) &&
        amount(value.amount)
    case 'undone':
      return true
    case 'lastRound':
      return value.reason === 'time' || value.reason === 'agreed'
    case 'playerChanged':
      return [value.name, value.previousName].every((name) => typeof name === 'string' && name.length > 0) &&
        [value.controller, value.previousController].every((controller) => controller === 'human' || controller === 'computer')
    case 'turnEnded':
      return isId(value.nextPlayerId, players) && phases.includes(value.phase as Phase)
    case 'gameWon':
      return isId(value.winnerId, players)
    default:
      return false
  }
}

function isGameEventHistory(value: unknown, players: readonly Player[]): value is GameEventHistory {
  if (!Array.isArray(value)) return false
  let previousTurn = 0
  return value.every((event, index) => {
    if (!isGameEvent(event, players) || event.id !== index + 1 || event.turn < previousTurn) return false
    previousTurn = event.turn
    return true
  })
}

/** One non-negative amount per seat and round. The chart it feeds is an extra, so a damaged one is only dropped. */
function isWorthHistory(value: unknown, seats: number, rounds: number): boolean {
  return Array.isArray(value) && value.length <= rounds + 1 && value.every((round) => Array.isArray(round) && round.length === seats && round.every((worth) => isInteger(worth)))
}

function isGameState(value: unknown): value is GameState {
  if (!isRecord(value) || !isEditionId(value.editionId)) return false
  const players = value.players
  if (
    !Array.isArray(players) ||
    players.length < 2 ||
    players.length > MAX_PLAYERS ||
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
    !isDeck(value.decks.chance, 'chance', players) ||
    !isDeck(value.decks.communityChest, 'communityChest', players) ||
    !isInteger(value.randomState, 0, 0xffffffff) ||
    (value.round !== undefined && !isInteger(value.round, 1)) ||
    (value.firstPlayer !== undefined && !isInteger(value.firstPlayer, 0, players.length - 1)) ||
    (value.finishedEarly !== undefined && value.finishedEarly !== true) ||
    (value.roundLimit !== undefined && value.roundLimit !== null && !isInteger(value.roundLimit, 1)) ||
    (value.timeLimit !== undefined && !isInteger(value.timeLimit, 1)) ||
    (value.playedMs !== undefined && !isInteger(value.playedMs)) ||
    (value.houseRules !== undefined && !(Array.isArray(value.houseRules) && readHouseRules(value.houseRules).length === value.houseRules.length)) ||
    (value.parkingPot !== undefined && !isInteger(value.parkingPot)) ||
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
    // 3 is kept after the third doubles sends the player to Jail, until the turn ends.
    !isInteger(value.doublesCount, 0, 3) ||
    typeof value.message !== 'string' ||
    (value.events !== undefined && !isGameEventHistory(value.events, players)) ||
    (value.computerTradeTracking !== undefined && !isComputerTradeTracking(value.computerTradeTracking, players))
  ) return false

  const state = value as unknown as GameState
  if (state.bankruptcyOrder !== undefined &&
    (!isUniqueIntegerArray(state.bankruptcyOrder, 0, players.length - 1) ||
      !state.bankruptcyOrder.every((id) => players[id].bankrupt))) return false

  for (const [rawIndex, ownerId] of Object.entries(state.owners)) {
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

  for (const [rawIndex, development] of Object.entries(state.buildings)) {
    const index = Number(rawIndex)
    if (
      !/^(0|[1-9]\d*)$/.test(rawIndex) ||
      !isInteger(index, 0, SPACES.length - 1) ||
      SPACES[index].type !== 'property' ||
      !isInteger(development, 1, 4) && development !== 'hotel' ||
      state.owners[index] === undefined
    ) return false
  }

  // A bankrupt player's mortgaged property stays mortgaged while the bank auctions it.
  const bankAuctioned = (index: number) => state.auction?.propertyIndex === index ||
    (state.bankAuctionQueue?.propertyIndices.includes(index) ?? false)
  if (!state.mortgaged.every((index) => {
    const space = SPACES[index]
    return (space.type === 'property' || space.type === 'railroad' || space.type === 'utility') &&
      (state.owners[index] !== undefined || bankAuctioned(index))
  })) return false

  // Monopoly development is bounded by the physical bank supply.
  const housesInUse = Object.values(state.buildings).reduce(
    (total, development) => total + (typeof development === 'number' ? development : 0),
    0,
  )
  const hotelsInUse = Object.values(state.buildings).filter((development) => development === 'hotel').length
  if (housesInUse > 32 || hotelsInUse > 12) return false
  for (const index of Object.keys(state.buildings).map(Number)) {
    if (state.mortgaged.includes(index)) return false
  }

  if (state.auction !== null && !isAuction(state.auction, players)) return false
  if (state.trade !== null && !isTrade(state.trade, players)) return false
  if (state.bankAuctionQueue !== null && !isBankAuctionQueue(state.bankAuctionQueue)) return false

  // Phase and continuation fields must describe one coherent, resumable state.
  if ((state.phase === 'auction') !== (state.auction !== null)) return false
  if ((state.phase === 'trade') !== (state.trade !== null)) return false
  if (state.phase === 'debt' && state.debt === null) return false
  if (state.debt !== null && state.phase !== 'debt' &&
    !(state.phase === 'trade' && state.trade?.resumePhase === 'debt')) return false
  if (state.phase === 'gameOver' !== (state.winnerId !== null)) return false
  if (state.auction !== null && (state.trade !== null || state.debt !== null)) return false
  if (state.bankAuctionQueue !== null && state.phase === 'auction' && state.auction === null) return false
  if (state.debt === null) {
    if (state.debtResumePhase !== null || state.pendingPayments.length > 0 || state.debtContinuation !== null) return false
  } else {
    // A debt for the bail after the third failed Jail roll resumes through its continuation instead.
    if (state.debtResumePhase === null && state.debtContinuation?.type !== 'jailBail') return false
    if (state.phase !== 'debt' && state.phase !== 'trade') return false
    if (players[state.debt.debtorId].bankrupt) return false
    if (state.debt.creditorId !== null && players[state.debt.creditorId].bankrupt) return false
    if (state.debtContinuation !== null && state.debtContinuation.type === 'jailBail' &&
      (!players[state.debt.debtorId].inJail || state.debt.creditorId !== null)) return false
  }
  const trade = state.trade
  if (state.phase === 'trade' && trade !== null) {
    const proposer = players[trade.proposerId]
    const recipient = players[trade.recipientId]
    if (proposer.bankrupt || recipient.bankrupt) return false
    if (trade.offer.cash > proposer.cash || trade.request.cash > recipient.cash) return false
    if (trade.offer.properties.some((index) => state.owners[index] !== proposer.id) ||
      trade.request.properties.some((index) => state.owners[index] !== recipient.id)) return false
    if (!isUniqueDeckNameArray(trade.offer.jailFreeCards) ||
      !isUniqueDeckNameArray(trade.request.jailFreeCards) ||
      trade.offer.jailFreeCards.some((deck) => !proposer.jailFreeCards.includes(deck)) ||
      trade.request.jailFreeCards.some((deck) => !recipient.jailFreeCards.includes(deck))) return false
    if (trade.offer.properties.some((index) => trade.request.properties.includes(index))) return false
  }
  if (state.auction !== null) {
    const auction = state.auction
    if (state.owners[auction.propertyIndex] !== undefined) return false
    if (auction.participants.some(({ playerId }) => players[playerId].bankrupt)) return false
    if (auction.currentBidderId !== null &&
      !auction.participants.some(({ playerId, status }) => playerId === auction.currentBidderId && status === 'active')) return false
    if (auction.highestBidderId !== null &&
      !auction.participants.some(({ playerId }) => playerId === auction.highestBidderId)) return false
    if (auction.currentBidderId === null && auction.participants.some(({ status }) => status === 'active')) return false
  }
  if (state.bankAuctionQueue !== null) {
    if (state.bankAuctionQueue.propertyIndices.some((index) => state.owners[index] !== undefined)) return false
    if (state.bankAuctionQueue.propertyIndices.some((index) =>
      state.auction !== null && state.auction.propertyIndex === index)) return false
  }
  if (state.phase === 'gameOver') {
    // Several players may remain only when the round limit, a house rule or the players themselves ended the game.
    const endedEarly = state.finishedEarly === true || (Boolean(state.roundLimit) && state.round === state.roundLimit) ||
      (Array.isArray(state.houseRules) && state.houseRules.includes('firstBankruptcy') && players.some((player) => player.bankrupt))
    if ((players.filter((player) => !player.bankrupt).length !== 1 && !endedEarly) ||
      players[state.winnerId as number].bankrupt) return false
  } else if (state.winnerId !== null) return false
  if (state.bankruptcySummary !== null && !(
    isRecord(state.bankruptcySummary) &&
    typeof state.bankruptcySummary.debtorName === 'string' &&
    (state.bankruptcySummary.creditorName === null || typeof state.bankruptcySummary.creditorName === 'string') &&
    isInteger(state.bankruptcySummary.cash) &&
    Array.isArray(state.bankruptcySummary.properties) &&
    state.bankruptcySummary.properties.every((name) => typeof name === 'string') &&
    isInteger(state.bankruptcySummary.buildingProceeds) &&
    Array.isArray(state.bankruptcySummary.jailFreeCards) &&
    state.bankruptcySummary.jailFreeCards.every(isDeckName)
  )) return false

  return true
}

/** Validate an untrusted GameState without mutating it. */
export function validateGameState(value: unknown): value is GameState {
  return isGameState(value)
}

/** The stored save as this window last wrote or read it, and the game it took over from another window. */
let knownSave: string | null = null
let adoptedGame: GameState | null = null
let removedElsewhere = false
/** The last opening of a file this window knows of; 0 before the first one. */
let openedAt = 0

function openingOf(raw: string | null): number {
  try {
    const opened = (JSON.parse(raw ?? 'null') as Partial<SaveEnvelope> | null)?.opened
    return isInteger(opened) ? opened : 0
  } catch {
    return 0
  }
}

/** Call before a game from a file starts, so that other windows go back to its moment as well. */
export function noteOpenedGame(now = Date.now()): void {
  openedAt = Math.max(now, openedAt + 1)
}

/** True when a file was opened in another window after this one last looked. */
function isOpenedElsewhere(): boolean {
  return openingOf(window.localStorage.getItem(GAME_SAVE_KEY)) > openedAt
}

/**
 * True when another window of the game has saved since this one did. The app and a forgotten browser
 * tab share one save, so a window that was left behind must not write its old game over a newer one.
 */
export function isSavedElsewhere(): boolean {
  try {
    const raw = window.localStorage.getItem(GAME_SAVE_KEY)
    return typeof raw === 'string' && raw !== knownSave
  } catch {
    return false
  }
}

/** The stored save, without counting it as known to this window. */
function peekGameSave(): GameState | null {
  const known = knownSave
  const opened = openedAt
  const result = readGameSave()
  knownSave = known
  openedAt = opened
  return result.status === 'loaded' ? result.game : null
}

/** The same moment of the same game; only the clock may have gone on. */
export function isSameMoment(saved: GameState, game: GameState): boolean {
  return JSON.stringify({ ...saved, playedMs: 0 }) === JSON.stringify({ ...game, playedMs: 0 })
}

/**
 * True when `saved` is an earlier moment of the same game: a tab that still runs an older version of the
 * app writes its old state whenever it is left. Games are told apart by the seed of their shuffle, which
 * changes only when a deck runs out; a long common history tells the same. The whole history has to agree:
 * a log that started again, because an entry could not be read, may repeat a single event by chance.
 */
export function isEarlierMoment(saved: GameState, game: GameState): boolean {
  const last = saved.events?.at(-1)
  const since = game.events?.at(-1)
  if (!last || !since || last.id >= since.id || saved.editionId !== game.editionId) return false
  // A player renamed since then had another name at that moment.
  const names = game.players.map(({ name }) => name)
  for (const event of [...game.events ?? []].reverse()) {
    if (event.id <= last.id) break
    if (event.type === 'playerChanged' && event.actorId !== null) names[event.actorId] = event.previousName
  }
  if (saved.players.map(({ name }) => name).join('\n') !== names.join('\n')) return false
  if (saved.randomState !== game.randomState && last.id < 20) return false
  return JSON.stringify(game.events?.slice(0, saved.events?.length)) === JSON.stringify(saved.events)
}

/**
 * The game another window has saved since, to go on with here; null when there is none. An older moment
 * of `game` is no news: it is replaced by the game as it is here.
 */
export function adoptSaveFromElsewhere(game: GameState | null = null): GameState | null {
  if (!isSavedElsewhere()) return null
  removedElsewhere = false
  const saved = peekGameSave()
  // A save this version cannot read stays as it is.
  if (!saved) return null
  if (game && !isOpenedElsewhere() && isEarlierMoment(saved, game)) {
    saveGame(game)
    return null
  }
  knownSave = window.localStorage.getItem(GAME_SAVE_KEY)
  openedAt = Math.max(openedAt, openingOf(knownSave))
  adoptedGame = saved
  return saved
}

/** The save was removed in another window: the player has given that game up. */
export function forgetGameSave(): void {
  removedElsewhere = true
}

/** Saves again when the window is left or reloaded, unless another window is ahead or has given the game up. */
export function keepGameSave(game: GameState): boolean {
  if (removedElsewhere) return true
  if (isSavedElsewhere()) {
    const saved = peekGameSave()
    if (!saved || isOpenedElsewhere() || !isEarlierMoment(saved, game)) return true
  }
  return saveGame(game)
}

/** Persist the complete game snapshot. Returns false if validation or storage fails. */
export function saveGame(game: GameState, storage?: StorageLike): boolean {
  try {
    // A game taken over from another window is stored already; writing it back would only echo.
    if (!storage && game === adoptedGame && !isSavedElsewhere()) return true
    if (!validateGameState(game)) return false
    const target = storage ?? window.localStorage
    const envelope: SaveEnvelope = {
      version: GAME_SAVE_VERSION,
      appVersion: __APP_VERSION__,
      ...(!storage && openedAt > 0 ? { opened: openedAt } : {}),
      game: { ...game, events: game.events ?? [] },
    }
    const serialized = JSON.stringify(envelope)
    target.setItem(GAME_SAVE_KEY, serialized)
    if (!storage) {
      knownSave = serialized
      removedElsewhere = false
    }
    return true
  } catch {
    // Includes unavailable localStorage getters, quota errors and serialization failures.
    return false
  }
}

/** Read and validate a save; unsupported schema versions are distinguished from corrupt data. */
export function readGameSave(storage?: StorageLike): GameSaveReadResult {
  try {
    const target = storage ?? window.localStorage
    const raw = target.getItem(GAME_SAVE_KEY)
    if (!storage) {
      knownSave = raw
      openedAt = Math.max(openedAt, openingOf(raw))
    }
    if (raw === null) return { status: 'missing' }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { status: 'invalid' }
    }

    if (!isRecord(parsed) || !isInteger(parsed.version, 1)) return { status: 'invalid' }
    if (parsed.version !== 1 && parsed.version !== GAME_SAVE_VERSION) return { status: 'unsupported-version' }
    if (!isRecord(parsed.game)) return { status: 'invalid' }
    if (parsed.appVersion !== undefined && (typeof parsed.appVersion !== 'string' || parsed.appVersion.length === 0)) {
      return { status: 'invalid' }
    }
    const savedGame = parsed.game as unknown as GameState
    const migratedEvents = (Array.isArray(savedGame.events) ? savedGame.events : []).map((event) => {
      if (!isRecord(event) || event.type !== 'cardDrawn' || typeof event.cardText !== 'string') return event
      const deck = event.deck
      if (!isDeckName(deck)) return event
      const cardId = CARDS[deck].findIndex((card) => card.text === event.cardText)
      if (cardId < 0) return event
      const migratedEvent = { ...event }
      delete migratedEvent.cardText
      delete migratedEvent.outcome
      return { ...migratedEvent, cardId }
    })
    if (!Array.isArray(savedGame.players)) return { status: 'invalid' }
    const migratedPlayers = savedGame.players.map((player) => {
      if (!isRecord(player)) return player
      return {
        ...player,
        controller: parsed.version === 1 ? player.controller ?? 'human' : player.controller,
        difficulty: (parsed.version === 1 ? player.controller ?? 'human' : player.controller) === 'human'
          ? null
          : player.difficulty === 'easy' || player.difficulty === 'hard' || player.difficulty === 'normal'
            ? player.difficulty
            : player.difficulty === 'medium' || player.difficulty === null || player.difficulty === undefined
              ? 'normal'
              : player.difficulty,
      }
    })
    const migratedGame = {
      ...savedGame,
      editionId: savedGame.editionId ?? DEFAULT_EDITION_ID,
      players: migratedPlayers,
      events: migratedEvents,
      worthHistory: isWorthHistory(savedGame.worthHistory, savedGame.players.length, savedGame.round ?? 1) ? savedGame.worthHistory : undefined,
    }
    const withLog = { ...migratedGame, events: migratedEvents as GameEventHistory }
    if (validateGameState(withLog)) return { status: 'loaded', game: withLog }
    // The log only tells what happened. An entry this version cannot read, such as one written by a
    // newer version, must not cost the players their money and properties.
    const withoutLog: unknown = { ...migratedGame, events: [] }
    return validateGameState(withoutLog) ? { status: 'loaded', game: withoutLog } : { status: 'invalid' }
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
