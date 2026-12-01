import type { PropertyGroup } from '../board/types'

/** Rent at each development level: undeveloped, 1–4 houses, then hotel. */
export type PropertyRentTable = readonly [
  base: number,
  oneHouse: number,
  twoHouses: number,
  threeHouses: number,
  fourHouses: number,
  hotel: number,
]

/**
 * Classic Monopoly street rents, keyed by the exact board-space name.
 * Board order, purchase prices and colour groups remain in board/spaces.ts.
 */
export const PROPERTY_RENT: Readonly<Record<string, PropertyRentTable>> = {
  'Mediterranean Avenue': [2, 10, 30, 90, 160, 250],
  'Baltic Avenue': [4, 20, 60, 180, 320, 450],
  'Oriental Avenue': [6, 30, 90, 270, 400, 550],
  'Vermont Avenue': [6, 30, 90, 270, 400, 550],
  'Connecticut Avenue': [8, 40, 100, 300, 450, 600],
  'St. Charles Place': [10, 50, 150, 450, 625, 750],
  'States Avenue': [10, 50, 150, 450, 625, 750],
  'Virginia Avenue': [12, 60, 180, 500, 700, 900],
  'St. James Place': [14, 70, 200, 550, 750, 950],
  'Tennessee Avenue': [14, 70, 200, 550, 750, 950],
  'New York Avenue': [16, 80, 220, 600, 800, 1000],
  'Kentucky Avenue': [18, 90, 250, 700, 875, 1050],
  'Indiana Avenue': [18, 90, 250, 700, 875, 1050],
  'Illinois Avenue': [20, 100, 300, 750, 925, 1100],
  'Atlantic Avenue': [22, 110, 330, 800, 975, 1150],
  'Ventnor Avenue': [22, 110, 330, 800, 975, 1150],
  'Marvin Gardens': [24, 120, 360, 850, 1025, 1200],
  'Pacific Avenue': [26, 130, 390, 900, 1100, 1275],
  'North Carolina Avenue': [26, 130, 390, 900, 1100, 1275],
  'Pennsylvania Avenue': [28, 150, 450, 1000, 1200, 1400],
  'Park Place': [35, 175, 500, 1100, 1300, 1500],
  Boardwalk: [50, 200, 600, 1400, 1700, 2000],
}

/** Backwards-compatible base-rent lookup for existing rent calculations. */
export const BASE_RENT: Readonly<Record<string, number>> = Object.fromEntries(
  Object.entries(PROPERTY_RENT).map(([name, rents]) => [name, rents[0]]),
)

/** Classic cost to build one house on a property in each colour group. */
export const HOUSE_COST_BY_GROUP: Readonly<Record<PropertyGroup, number>> = {
  brown: 50,
  lightBlue: 50,
  pink: 100,
  orange: 100,
  red: 150,
  yellow: 150,
  green: 200,
  darkBlue: 200,
}

export const RAILROAD_RENT = [25, 50, 100, 200] as const
export const UTILITY_MULTIPLIERS = [4, 10] as const

export type { PropertyGroup }
