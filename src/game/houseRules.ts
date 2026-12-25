/** Popular changes to the classic rules, chosen for a whole game before it starts. */
export const HOUSE_RULES = ['parkingPot', 'doubleSalary', 'noAuctions'] as const
export type HouseRule = typeof HOUSE_RULES[number]

/** The rules from any list, in their fixed order and without unknown entries. */
export function readHouseRules(value: unknown): HouseRule[] {
  return Array.isArray(value) ? HOUSE_RULES.filter((rule) => value.includes(rule)) : []
}
