import type { DeckName, Phase, PlayerController, TradeAssets } from './state'

/** Stable, serializable description of one domain transition in a game. */
export type GameEventBase = {
  /** Monotonically increasing within one game; also provides deterministic ordering. */
  id: number
  /** One-based turn number at the time the event was produced. */
  turn: number
  /** Player responsible for the action, or null for game-level transitions. */
  actorId: number | null
}

export type GameEvent =
  | (GameEventBase & { type: 'gameStarted'; playerIds: readonly number[]; /** Who rolled the highest before the game, and how much. */ opening?: { playerId: number; total: number }; /** Who got more cash than the others. */ headStart?: readonly number[] })
  | (GameEventBase & { type: 'propertiesDealt'; propertyIndices: readonly number[] })
  | (GameEventBase & { type: 'diceRolled'; dice: readonly [number, number]; total: number; doubles: boolean; context: 'turn' | 'jail' })
  | (GameEventBase & { type: 'playerMoved'; from: number; to: number; steps: number; viaCard: boolean; passedGo: boolean; salary: number })
  | (GameEventBase & { type: 'propertyPurchased'; propertyIndex: number; price: number })
  | (GameEventBase & { type: 'purchaseDeclined'; propertyIndex: number; /** Without auctions: there was no choice, the cash was too low. */ cannotAfford?: true; /** By a house rule: the player has not passed GO yet. */ firstLap?: true })
  /** By a house rule: the owner is in Jail and gets nothing. */
  | (GameEventBase & { type: 'rentWaived'; propertyIndex: number; ownerId: number })
  | (GameEventBase & { type: 'rentPaid'; propertyIndex: number; debtorId: number; creditorId: number; amount: number; paid: number; unpaid: number })
  | (GameEventBase & { type: 'cashCollected'; reason: 'card' | 'parking' | 'other'; amount: number })
  | (GameEventBase & { type: 'payment'; reason: 'tax' | 'card' | 'bail' | 'repair' | 'other'; debtorId: number; creditorId: number | null; amount: number; paid: number; unpaid: number })
  | (GameEventBase & { type: 'taxPaid'; propertyIndex: number; tax: 'income' | 'luxury'; amount: number; paid: number; unpaid: number })
  | (GameEventBase & { type: 'cardDrawn'; deck: DeckName; cardId: number })
  | (GameEventBase & { type: 'jail'; action: 'sent' | 'attemptFailed' | 'releasedByDoubles' | 'releasedByCard' | 'releasedByBail'; reason: 'goToJail' | 'threeDoubles' | 'card' | 'bail' | 'doubles'; attempt?: number; dice?: readonly [number, number]; amount?: number })
  | (GameEventBase & { type: 'auction'; action: 'started' | 'bid' | 'passed' | 'won' | 'endedWithoutSale'; propertyIndex: number; bidderId?: number; amount?: number })
  | (GameEventBase & { type: 'trade'; action: 'proposed' | 'accepted' | 'rejected'; proposerId: number; recipientId: number; offer?: TradeAssets; request?: TradeAssets; reason?: 'favourable' | 'unfavourable' | 'monopolyRisk' })
  | (GameEventBase & { type: 'debt'; action: 'incurred' | 'settled' | 'bankrupt'; debtorId: number; creditorId: number | null; amount: number; paid?: number })
  | (GameEventBase & { type: 'bankruptcy'; debtorId: number; creditorId: number | null; cashTransferred: number; propertyIndices: readonly number[]; jailFreeCardsReturned: readonly DeckName[] })
  | (GameEventBase & { type: 'propertyFinancing'; action: 'mortgaged' | 'unmortgaged'; propertyIndex: number; amount: number })
  | (GameEventBase & { type: 'buildingChanged'; action: 'builtHouse' | 'builtHotel' | 'soldBuilding'; propertyIndex: number; previousLevel: number | 'hotel' | null; nextLevel: number | 'hotel' | null; amount: number })
  /** Names as they were: later the players may be called differently again. */
  | (GameEventBase & { type: 'playerChanged'; name: string; previousName: string; controller: PlayerController; previousController: PlayerController })
  /** A person took back the last purchase, building or mortgage, whose own events are gone. */
  | (GameEventBase & { type: 'undone' })
  /** The current round has become the last one: the agreed time of play is over, or the players want to finish. */
  | (GameEventBase & { type: 'lastRound'; reason: 'time' | 'agreed' })
  | (GameEventBase & { type: 'turnEnded'; nextPlayerId: number; phase: Phase })
  | (GameEventBase & { type: 'gameWon'; winnerId: number })

/**
 * Optional on GameState so saves created before Stage 19 (Stage 18, save
 * envelope version 1) remain valid. New games initialize this to an empty list.
 */
export type GameEventHistory = readonly GameEvent[]

/** Event payload union without generated ordering metadata. */
export type GameEventPayload = GameEvent extends infer Event ? Event extends GameEvent ? Omit<Event, keyof GameEventBase> : never : never
