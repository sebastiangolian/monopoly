/** Popular changes to the classic rules, chosen for a whole game before it starts. */
export const HOUSE_RULES = ['parkingPot', 'doubleSalary', 'noAuctions', 'firstLap', 'noRentInJail', 'dealtSpaces', 'firstBankruptcy'] as const
export type HouseRule = typeof HOUSE_RULES[number]

/** How many spaces everyone gets with `dealtSpaces`: enough to trade from the first turn, too few for a whole board. */
export const DEALT_SPACES = 4

/** The rules from any list, in their fixed order and without unknown entries. */
export function readHouseRules(value: unknown): HouseRule[] {
  return Array.isArray(value) ? HOUSE_RULES.filter((rule) => value.includes(rule)) : []
}
