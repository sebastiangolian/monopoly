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

export type Player = {
  id: number
  name: string
  cash: number
  position: number
  /** Token colour (CSS colour), distinct per player. */
  color: string
  /** Sent to Jail (by three doubles or Go To Jail). */
  inJail: boolean
  /** Failed doubles attempts made in the current Jail stay; reset on release. */
  jailAttempts: number
  /** A player who has declared bankruptcy is permanently out of the game. */
  bankrupt: boolean
  /** Held Get Out of Jail Free cards, each remembering the deck it returns to. */
  jailFreeCards: readonly DeckName[]
}

/** Rent a player could not fully pay; kept so a later bankruptcy flow can resolve it. */
export type Debt = {
  debtorId: number
  /** `null` = the bank. */
  creditorId: number | null
  amount: number
}

/** `debt` blocks play until the active player's outstanding obligation is resolved. */
export type Phase = 'debt' | 'jail' | 'roll' | 'decision' | 'endTurn'

export type GameState = {
  players: readonly Player[]
  current: number
  phase: Phase
  /** Space index -> id of the owning player. Absent = unowned. */
  owners: Readonly<Record<number, number>>
  /** The single outstanding obligation that currently blocks the game, if any. */
  debt: Debt | null
  decks: Readonly<Record<DeckName, Deck>>
  /** Seed state for deterministic future deck shuffles. */
  randomState: number
  lastCard: CardDraw | null
  dice: readonly [number, number] | null
  /** Consecutive doubles rolled by the active player this turn. */
  doublesCount: number
  message: string
}
