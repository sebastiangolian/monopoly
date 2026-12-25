import type { HouseRule } from './houseRules'
import type { GameEventHistory } from './events'

export type DeckName = 'chance' | 'communityChest'

/** Card ids (indexes into `CARDS[deck]`): `draw` is drawn from the front; used cards go to `discard`. */
export type Deck = {
  draw: readonly number[]
  discard: readonly number[]
}

/** The most recently drawn card, kept for display until the next roll or turn. */
export type CardDraw = {
  deck: DeckName
  text: string
  /** What the card did to the player, e.g. "Collects $50." */
  outcome: string
}

export type PlayerController = 'human' | 'computer'

export type ComputerDifficulty = 'easy' | 'normal' | 'medium' | 'hard'

export type Player = {
  /** Who controls this seat; computer decision-making is implemented in a later stage. */
  controller: PlayerController
  /** Computer strategy preset; medium is accepted only for legacy save compatibility. */
  difficulty: ComputerDifficulty | null
  id: number
  name: string
  cash: number
  position: number
  /** Token colour (CSS colour), distinct per player. */
  color: string
  /** The chosen playing piece; a game from before the choice has the piece of the seat. */
  piece?: number
  /** Has passed GO; kept only with the house rule that nobody buys before that. */
  lapped?: true
  /** Sent to Jail (by three doubles or Go To Jail). */
  inJail: boolean
  /** Failed doubles attempts made in the current Jail stay; reset on release. */
  jailAttempts: number
  /** A player who has declared bankruptcy is permanently out of the game. */
  bankrupt: boolean
  /** Held Get Out of Jail Free cards, each remembering the deck it returns to. */
  jailFreeCards: readonly DeckName[]
}

/** One ordered payment in a multi-player card effect. */
export type PaymentInstruction = {
  /** Stable player id of the player who must pay this instruction. */
  debtorId: number
  /** Stable player id of the player receiving this payment; null means the bank. */
  creditorId: number | null
  /** Amount owed by this debtor to this creditor for this instruction. */
  amount: number
}

export type DebtContinuation = {
  type: 'jailBail'
  dice: readonly [number, number]
}

export type Debt = {
  debtorId: number
  /** `null` = the bank. */
  creditorId: number | null
  amount: number
}

/** A participant may continue bidding or permanently drop out of the current auction. */
export type AuctionParticipantStatus = 'active' | 'dropped'

/** Stable player identity and bidding status for one auction participant. */
export type AuctionParticipant = {
  playerId: number
  status: AuctionParticipantStatus
}

/**
 * Serializable auction snapshot. turnOrder is fixed when the auction starts and
 * contains eligible player ids in clockwise order, including the active player.
 * participants retain that same order while their status records drop-outs.
 */
export type AuctionState = {
  /** Board index of the unowned purchasable space being auctioned. */
  propertyIndex: number
  /** All eligible players, in the same order as turnOrder. */
  participants: readonly AuctionParticipant[]
  /** Fixed clockwise order of all participants for deterministic bidding. */
  turnOrder: readonly number[]
  /** Player expected to act next; null only when no further response is pending. */
  currentBidderId: number | null
  /** Current highest offer; zero means nobody has bid yet. */
  currentBid: number
  /** Player who made the current highest offer, or null before the first bid. */
  highestBidderId: number | null
}

/**
 * Ordered properties returned to the bank after bankruptcy. The queue is a
 * serializable continuation: property indexes are stored in ascending board
 * order, and resumePhase records the interrupted phase to restore once every
 * bank auction (including any debt raised by a mortgage transfer) is complete.
 */
export type BankAuctionQueue = {
  /** Remaining purchasable board indexes, in deterministic board order. */
  propertyIndices: readonly number[]
  /** Phase to resume after the final queued property has been auctioned. */
  resumePhase: Exclude<Phase, 'debt' | 'auction' | 'gameOver'>
}

/** Debt, auctions and pending trades block normal play until their flows resolve. */
export type Phase = 'debt' | 'auction' | 'trade' | 'jail' | 'roll' | 'decision' | 'endTurn' | 'gameOver'

export type TradeAssets = {
  cash: number
  /** Board indexes of purchasable spaces offered by this participant. */
  properties: readonly number[]
  /** Get Out of Jail Free cards, identified by their source deck. */
  jailFreeCards: readonly DeckName[]
}

export type TradeResumePhase = Exclude<Phase, 'auction' | 'trade'>

/** A pending, serializable offer between two active players. */
export type ComputerTradeTracking = {
  /** Stable player id whose current turn owns these counters. */
  turnPlayerId: number
  /** Offers initiated by this bot during this turn. */
  proposalsThisTurn: number
  /** Canonical offer keys rejected during this turn. */
  rejectedOffers: readonly string[]
}

/** Canonical, order-independent identity for an offer, safe to persist in a save. */
export function getTradeOfferKey(
  proposerId: number,
  recipientId: number,
  offer: TradeAssets,
  request: TradeAssets,
): string {
  const normalize = (assets: TradeAssets) => ({
    cash: assets.cash,
    properties: [...assets.properties].sort((a, b) => a - b),
    jailFreeCards: [...assets.jailFreeCards].sort(),
  })
  return JSON.stringify({ proposerId, recipientId, offer: normalize(offer), request: normalize(request) })
}

export type TradeState = {
  proposerId: number
  recipientId: number
  offer: TradeAssets
  request: TradeAssets
  resumePhase: TradeResumePhase
  /** A person asked a computer for more, and this is all it gives; it is asked only once. */
  answer?: 'lastWord'
}

export type BankruptcySummary = {
  debtorName: string
  creditorName: string | null
  cash: number
  properties: readonly string[]
  /** Cash raised by liquidating all debtor-owned houses and hotels. */
  buildingProceeds: number
  jailFreeCards: readonly DeckName[]
}

/**
 * Return the non-bankrupt players after the active player in turn order.
 * Player ids are used for payment records; array indexes are used only for
 * the current-turn pointer. The active player is intentionally excluded.
 */
export function playersAfterActiveInTurnOrder(
  players: readonly Player[],
  current: number,
): Player[] {
  if (players.length === 0 || current < 0 || current >= players.length) return []
  const ordered: Player[] = []
  for (let offset = 1; offset < players.length; offset++) {
    const player = players[(current + offset) % players.length]
    if (!player.bankrupt) ordered.push(player)
  }
  return ordered
}

export type FinalStanding = {
  playerId: number
  playerName: string
  bankrupt: boolean
  cash: number
  propertyValue: number
  netWorth: number
}

/** Development level for a street: one to four houses, or a hotel. Missing entries are undeveloped. */
export type PropertyDevelopment = 1 | 2 | 3 | 4 | 'hotel'

export type GameState = {
  /** Stable selected board edition identifier. */
  editionId: string
  /** Ordered domain history; optional only for backwards compatibility with pre-Stage 19 saves. */
  events?: GameEventHistory
  /** Player ids in the order they were eliminated; used for final standings. */
  bankruptcyOrder?: readonly number[]
  /** Most recent bankruptcy, retained for a clear post-resolution UI summary. */
  bankruptcySummary: BankruptcySummary | null
  /** Current round, from 1: it advances when the turn passes back to the first remaining player. Optional for older saves. */
  round?: number
  /** Seat that began the game, where every round starts; absent means the first seat. */
  firstPlayer?: number
  /** Last round of the game, after which the highest net worth wins; null or absent means no limit. */
  roundLimit?: number | null
  /** Agreed minutes of play; when they are over the current round becomes the `roundLimit`. */
  timeLimit?: number
  /** Milliseconds played so far, up to the last turn that is over; only with a time limit. */
  playedMs?: number
  /** The players ended the game before it was over by itself: at once, or after the round that is being played. */
  finishedEarly?: true
  /** House rules of this game; absent means the classic rules. */
  houseRules?: readonly HouseRule[]
  /** What the players have paid to the bank since somebody last landed on Free Parking; only with that house rule. */
  parkingPot?: number
  /** Net worth of every player in seat order: at the start, then after each round. Absent in games started before it was kept. */
  worthHistory?: readonly (readonly number[])[]
  /** Stable player id of the winner; null until the game ends. */
  winnerId: number | null
  /** Current auction snapshot; null outside the auction phase. */
  auction: AuctionState | null
  /** Remaining bank-returned properties and the phase to resume after their auctions. */
  bankAuctionQueue: BankAuctionQueue | null
  /** Pending player-to-player offer; null outside the trade phase. */
  trade: TradeState | null
  /** Persisted per-turn bot proposal limits and rejected-offer memory. Optional for older saves. */
  computerTradeTracking?: ComputerTradeTracking
  players: readonly Player[]
  /** Array index of the player whose turn was interrupted by a payment queue. */
  current: number
  phase: Phase
  /** Space index -> id of the owning player. Absent = unowned. */
  owners: Readonly<Record<number, number>>
  /** Board index -> development level; absent entries represent zero houses. */
  buildings: Readonly<Record<number, PropertyDevelopment>>
  /** Board indexes of properties currently mortgaged. Ownership is retained. */
  mortgaged: readonly number[]
  /** The head of the payment queue: the single obligation currently blocking play. */
  debt: Debt | null
  /** Phase to resume after the current debt and every queued payment are resolved. */
  debtResumePhase: Exclude<Phase, 'debt' | 'auction' | 'trade'> | null
  /**
   * Ordered tail of a multi-player payment queue. The current obligation is
   * represented by `debt`; entries here are processed in array order. Each
   * instruction identifies its debtor, creditor and amount by stable player id.
   * Entries are ordered by turn order after `current`, not by player id.
   */
  pendingPayments: readonly PaymentInstruction[]
  /** Deferred action that must run after the debt is paid. */
  debtContinuation: DebtContinuation | null
  decks: Readonly<Record<DeckName, Deck>>
  /** Seed state for deterministic future deck shuffles. */
  randomState: number
  lastCard: CardDraw | null
  dice: readonly [number, number] | null
  /** Consecutive doubles rolled by the active player this turn. */
  doublesCount: number
  message: string
}
