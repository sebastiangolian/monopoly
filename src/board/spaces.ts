import type { BoardSpace } from './types'

export type PurchasableSpace = Extract<BoardSpace, { type: 'property' | 'railroad' | 'utility' }>

/** Mortgage proceeds for any purchasable board space: half its printed price. */
export function mortgageValue(space: PurchasableSpace): number {
  return Math.floor(space.price / 2)
}

/**
 * Interest on a mortgage, rounded up to the next whole currency unit (ceiling).
 * The same per-property rounding rule applies to transfer interest and unmortgaging.
 */
export function mortgageInterest(space: PurchasableSpace): number {
  return Math.ceil(mortgageValue(space) * 0.1)
}

/** Cost to release a mortgage: principal plus rounded-up 10% interest. */
export function unmortgageCost(space: PurchasableSpace): number {
  return mortgageValue(space) + mortgageInterest(space)
}

export const INCOME_TAX_AMOUNT = 200
export const LUXURY_TAX_AMOUNT = 100

const chance: BoardSpace = { type: 'card', name: 'Chance', deck: 'chance' }
const chest: BoardSpace = { type: 'card', name: 'Community Chest', deck: 'communityChest' }

/** The 40 spaces in clockwise order, starting at GO (bottom-right corner). */
export const SPACES: readonly BoardSpace[] = [
  { type: 'corner', name: 'GO', kind: 'go' },
  { type: 'property', name: 'Mediterranean Avenue', group: 'brown', price: 60 },
  chest,
  { type: 'property', name: 'Baltic Avenue', group: 'brown', price: 60 },
  { type: 'tax', name: 'Income Tax', amount: INCOME_TAX_AMOUNT },
  { type: 'railroad', name: 'Reading Railroad', price: 200 },
  { type: 'property', name: 'Oriental Avenue', group: 'lightBlue', price: 100 },
  chance,
  { type: 'property', name: 'Vermont Avenue', group: 'lightBlue', price: 100 },
  { type: 'property', name: 'Connecticut Avenue', group: 'lightBlue', price: 120 },
  { type: 'corner', name: 'Jail / Just Visiting', kind: 'jail' },
  { type: 'property', name: 'St. Charles Place', group: 'pink', price: 140 },
  { type: 'utility', name: 'Electric Company', price: 150, icon: '💡' },
  { type: 'property', name: 'States Avenue', group: 'pink', price: 140 },
  { type: 'property', name: 'Virginia Avenue', group: 'pink', price: 160 },
  { type: 'railroad', name: 'Pennsylvania Railroad', price: 200 },
  { type: 'property', name: 'St. James Place', group: 'orange', price: 180 },
  chest,
  { type: 'property', name: 'Tennessee Avenue', group: 'orange', price: 180 },
  { type: 'property', name: 'New York Avenue', group: 'orange', price: 200 },
  { type: 'corner', name: 'Free Parking', kind: 'freeParking' },
  { type: 'property', name: 'Kentucky Avenue', group: 'red', price: 220 },
  chance,
  { type: 'property', name: 'Indiana Avenue', group: 'red', price: 220 },
  { type: 'property', name: 'Illinois Avenue', group: 'red', price: 240 },
  { type: 'railroad', name: 'B&O Railroad', price: 200 },
  { type: 'property', name: 'Atlantic Avenue', group: 'yellow', price: 260 },
  { type: 'property', name: 'Ventnor Avenue', group: 'yellow', price: 260 },
  { type: 'utility', name: 'Water Works', price: 150, icon: '🚰' },
  { type: 'property', name: 'Marvin Gardens', group: 'yellow', price: 280 },
  { type: 'corner', name: 'Go To Jail', kind: 'goToJail' },
  { type: 'property', name: 'Pacific Avenue', group: 'green', price: 300 },
  { type: 'property', name: 'North Carolina Avenue', group: 'green', price: 300 },
  chest,
  { type: 'property', name: 'Pennsylvania Avenue', group: 'green', price: 320 },
  { type: 'railroad', name: 'Short Line', price: 200 },
  chance,
  { type: 'property', name: 'Park Place', group: 'darkBlue', price: 350 },
  { type: 'tax', name: 'Luxury Tax', amount: LUXURY_TAX_AMOUNT },
  { type: 'property', name: 'Boardwalk', group: 'darkBlue', price: 400 },
]
