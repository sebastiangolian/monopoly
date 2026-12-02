import type { DeckName } from './state'

/** Edition-independent card effects. Board destinations use stable clockwise board indexes. */
export type CardEffect =
  | { type: 'collect'; amount: number }
  | { type: 'pay'; amount: number }
  | { type: 'repair'; houseCost: number; hotelCost: number }
  | { type: 'collectFromEach'; amount: number }
  | { type: 'payEach'; amount: number }
  /** Advance (clockwise) to a stable board index; passing or landing on GO pays the salary. */
  | { type: 'moveTo'; spaceIndex: number }
  /** Advance to the nearest railroad (owner is paid twice the normal rent) or utility (10x dice). */
  | { type: 'nearest'; kind: 'railroad' | 'utility' }
  | { type: 'moveBack'; spaces: number }
  | { type: 'goToJail' }
  | { type: 'jailFree' }

export type Card = { text: string; effect: CardEffect }

/**
 * Standard core cards. A card's id is its index in its deck's array.
 */
export const CARDS: Readonly<Record<DeckName, readonly Card[]>> = {
  chance: [
    { text: 'Advance to GO. Collect $200.', effect: { type: 'moveTo', spaceIndex: 0 } },
    { text: 'Advance to Illinois Avenue.', effect: { type: 'moveTo', spaceIndex: 24 } },
    { text: 'Advance to St. Charles Place.', effect: { type: 'moveTo', spaceIndex: 11 } },
    { text: 'Advance to the nearest Utility.', effect: { type: 'nearest', kind: 'utility' } },
    { text: 'Advance to the nearest Railroad. Pay the owner twice the rent.', effect: { type: 'nearest', kind: 'railroad' } },
    { text: 'Advance to the nearest Railroad. Pay the owner twice the rent.', effect: { type: 'nearest', kind: 'railroad' } },
    { text: 'Bank pays you a dividend of $50.', effect: { type: 'collect', amount: 50 } },
    { text: 'Get Out of Jail Free.', effect: { type: 'jailFree' } },
    { text: 'Go back 3 spaces.', effect: { type: 'moveBack', spaces: 3 } },
    { text: 'Go to Jail. Do not pass GO, do not collect $200.', effect: { type: 'goToJail' } },
    { text: 'Speeding fine. Pay $15.', effect: { type: 'pay', amount: 15 } },
    { text: 'Take a trip to Reading Railroad.', effect: { type: 'moveTo', spaceIndex: 5 } },
    { text: 'Take a walk on the Boardwalk.', effect: { type: 'moveTo', spaceIndex: 39 } },
    { text: 'You have been elected Chairman of the Board. Pay each player $50.', effect: { type: 'payEach', amount: 50 } },
    { text: 'Your building loan matures. Collect $150.', effect: { type: 'collect', amount: 150 } },
    { text: 'Make general repairs on all your property: Pay $25 per house and $100 per hotel.', effect: { type: 'repair', houseCost: 25, hotelCost: 100 } },
  ],
  communityChest: [
    { text: 'Advance to GO. Collect $200.', effect: { type: 'moveTo', spaceIndex: 0 } },
    { text: 'Bank error in your favour. Collect $200.', effect: { type: 'collect', amount: 200 } },
    { text: "Doctor's fee. Pay $50.", effect: { type: 'pay', amount: 50 } },
    { text: 'From sale of stock you get $50.', effect: { type: 'collect', amount: 50 } },
    { text: 'Get Out of Jail Free.', effect: { type: 'jailFree' } },
    { text: 'Go to Jail. Do not pass GO, do not collect $200.', effect: { type: 'goToJail' } },
    { text: 'Holiday fund matures. Collect $100.', effect: { type: 'collect', amount: 100 } },
    { text: 'Income tax refund. Collect $20.', effect: { type: 'collect', amount: 20 } },
    { text: 'It is your birthday. Collect $10 from every player.', effect: { type: 'collectFromEach', amount: 10 } },
    { text: 'Life insurance matures. Collect $100.', effect: { type: 'collect', amount: 100 } },
    { text: 'Hospital fees. Pay $100.', effect: { type: 'pay', amount: 100 } },
    { text: 'School fees. Pay $50.', effect: { type: 'pay', amount: 50 } },
    { text: 'Receive $25 consultancy fee.', effect: { type: 'collect', amount: 25 } },
    { text: 'You have won second prize in a beauty contest. Collect $10.', effect: { type: 'collect', amount: 10 } },
    { text: 'You inherit $100.', effect: { type: 'collect', amount: 100 } },
    { text: 'You are assessed for street repairs: Pay $40 per house and $115 per hotel.', effect: { type: 'repair', houseCost: 40, hotelCost: 115 } },
  ],
}

/** Fisher–Yates shuffle driven by an injectable random source (`() => [0, 1)`). */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}


/** Fisher–Yates shuffle that advances and returns a serializable PRNG state. */
export function shuffledWithSeed<T>(
  items: readonly T[],
  seed: number,
): { items: T[]; seed: number } {
  let nextSeed = seed >>> 0
  const random = () => {
    nextSeed = (nextSeed + 0x6d2b79f5) >>> 0
    let value = nextSeed
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  return { items: shuffled(items, random), seed: nextSeed }
}
