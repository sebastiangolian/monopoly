import type { BoardSpace, CornerKind, PropertyGroup } from '../board/types'

/** Stable, edition-local identifier. Unlike a display name, this never changes with translation. */
export type SpaceId = string

/** A board position paired with its stable identifier. Array order defines clockwise movement. */
export type EditionSpace = {
  id: SpaceId
  space: BoardSpace
  /** Compact board label used when the full edition name cannot fit. */
  abbreviation?: string
}

export type CurrencyFormat = {
  /** Currency symbol, for example "$", "€" or "zł". */
  symbol: string
  /** Whether the symbol is rendered before or after the formatted number. */
  position: 'before' | 'after'
  /** Locale-independent separators so the edition controls its own display convention. */
  decimalSeparator: string
  groupSeparator: string
  /** Number of fractional digits displayed for currency amounts. */
  fractionDigits: 0 | 2
}

export type EditionDescription = {
  /** Short description suitable for the edition picker. */
  short: string
}

export type PropertyRentTable = readonly [
  base: number,
  oneHouse: number,
  twoHouses: number,
  threeHouses: number,
  fourHouses: number,
  hotel: number,
]

export type ClassicPricing = {
  mode: 'shared-classic'
}

/**
 * Full edition-specific schedules. Property rents are keyed by stable space id,
 * never by the localized/display name of a space.
 */
export type CustomPricing = {
  mode: 'custom'
  propertyRents: Readonly<Record<SpaceId, PropertyRentTable>>
  railroadRents: readonly [number, number, number, number]
  utilityMultipliers: readonly [number, number]
  houseCosts: Readonly<Record<PropertyGroup, number>>
  /** Optional price overrides; omitted values use the price stored on the board space. */
  prices?: Readonly<Record<SpaceId, number>>
  /** Optional mortgage overrides; omitted values use the edition mortgage policy. */
  mortgageValues?: Readonly<Record<SpaceId, number>>
}

export type EditionPricing = ClassicPricing | CustomPricing

export type MortgagePolicy = {
  /** Fraction of purchase price paid when mortgaging (classic: 0.5). */
  valueRatio: number
  /** Interest fraction charged when unmortgaging (classic: 0.1). */
  interestRate: number
  /** Rounding applied to mortgage interest and proceeds. */
  rounding: 'floor' | 'ceil' | 'round'
}

export type EditionEconomy = {
  startingCash: number
  goSalary: number
  jailBail: number
  incomeTax: number
  luxuryTax: number
  /** Repair card costs, independent of interface language. */
  repairs: {
    house: number
    hotel: number
  }
}

export type EditionCardEffect =
  | { type: 'collect'; amount: number }
  | { type: 'pay'; amount: number }
  | { type: 'repair'; houseCost: number; hotelCost: number }
  | { type: 'collectFromEach'; amount: number }
  | { type: 'payEach'; amount: number }
  | { type: 'moveTo'; spaceId: SpaceId }
  | { type: 'nearest'; kind: 'railroad' | 'utility' }
  | { type: 'moveBack'; spaces: number }
  | { type: 'goToJail' }
  | { type: 'jailFree' }

export type EditionCard = {
  /** Stable deck-local id used by persisted draw/discard piles. */
  id: string
  /** Edition-native card wording; intentionally independent of UI language. */
  text: string
  /** The wording with `{space}` for a name that a player chose. */
  template?: string
  effect: EditionCardEffect
}

export type EditionDecks = {
  chance: readonly EditionCard[]
  communityChest: readonly EditionCard[]
}

/**
 * All data that differs between board editions. Rules should consume this model
 * rather than importing a particular board, rent table, deck or economy constant.
 */
export type Edition = {
  id: string
  /** The printed edition under a board with the player's own names. */
  base?: string
  name: string
  description: EditionDescription
  currency: CurrencyFormat
  /** Exactly 40 entries for standard Monopoly boards; order is clockwise from GO. */
  spaces: readonly EditionSpace[]
  colourGroups: Readonly<Record<PropertyGroup, readonly SpaceId[]>>
  /** Explicit corner identifiers make validation and rules independent of names. */
  corners: Readonly<Record<CornerKind, SpaceId>>
  pricing: EditionPricing
  mortgage: MortgagePolicy
  economy: EditionEconomy
  decks: EditionDecks
}

export type EditionRegistry = Readonly<Record<string, Edition>>

/** Resolve an edition's stable space identifier to its clockwise board index. */
export function getEditionSpaceIndex(edition: Edition, spaceId: SpaceId): number {
  return edition.spaces.findIndex(({ id }) => id === spaceId)
}

/** Resolve an edition's board entry by stable identifier. */
export function getEditionSpace(edition: Edition, spaceId: SpaceId): EditionSpace | undefined {
  return edition.spaces.find((entry) => entry.id === spaceId)
}
