import type { PropertyGroup } from '../board/types'

/**
 * Rent data that the board definitions do not carry. Prices, groups and board order
 * stay in `board/spaces.ts`; this file only adds the standard base rent per colour-group
 * property (no houses/hotels), keyed by space name.
 *
 * Assumptions (documented per the issue):
 * - Owning the complete colour group doubles the base rent of its undeveloped properties.
 * - Railroad rent is 25 / 50 / 100 / 200 for 1 / 2 / 3 / 4 railroads owned.
 * - Utility rent is 4x the dice total with one utility owned, 10x with both.
 */
export const BASE_RENT: Readonly<Record<string, number>> = {
  'Mediterranean Avenue': 2,
  'Baltic Avenue': 4,
  'Oriental Avenue': 6,
  'Vermont Avenue': 6,
  'Connecticut Avenue': 8,
  'St. Charles Place': 10,
  'States Avenue': 10,
  'Virginia Avenue': 12,
  'St. James Place': 14,
  'Tennessee Avenue': 14,
  'New York Avenue': 16,
  'Kentucky Avenue': 18,
  'Indiana Avenue': 18,
  'Illinois Avenue': 20,
  'Atlantic Avenue': 22,
  'Ventnor Avenue': 22,
  'Marvin Gardens': 24,
  'Pacific Avenue': 26,
  'North Carolina Avenue': 26,
  'Pennsylvania Avenue': 28,
  'Park Place': 35,
  Boardwalk: 50,
}

export const RAILROAD_RENT = [25, 50, 100, 200] as const
export const UTILITY_MULTIPLIERS = [4, 10] as const

export type { PropertyGroup }
