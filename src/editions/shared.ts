import { SPACES } from '../board/spaces'
import { CARDS } from '../game/cards'
import { HOUSE_COST_BY_GROUP, PROPERTY_RENT, RAILROAD_RENT, UTILITY_MULTIPLIERS } from '../game/rents'
import type { BoardSpace, CornerKind, PropertyGroup } from '../board/types'
import type { Edition, EditionCard, EditionDecks, EditionSpace, SpaceId } from './types'

const groupNames: readonly PropertyGroup[] = ['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue']

export const SPACE_IDS = SPACES.map((_, index) => `space-${String(index + 1).padStart(2, '0')}`)

export function createEdition(
  id: string,
  name: string,
  description: string,
  currency: Edition['currency'],
  names: Readonly<Record<number, string>> = {},
  cardTexts?: Readonly<Record<'chance' | 'communityChest', readonly string[]>>,
  abbreviations: Readonly<Record<number, string>> = {},
): Edition {
  const spaces: EditionSpace[] = SPACES.map((source, index) => {
    const renamed = names[index] ? { ...source, name: names[index] } as BoardSpace : { ...source } as BoardSpace
    return { id: SPACE_IDS[index], space: renamed, ...(abbreviations[index] ? { abbreviation: abbreviations[index] } : {}) }
  })
    const cards = (deck: 'chance' | 'communityChest'): readonly EditionCard[] =>
    CARDS[deck].map((card, index) => {
      const effect = card.effect.type === 'moveTo'
        ? { type: 'moveTo' as const, spaceId: SPACE_IDS[card.effect.spaceIndex] }
        : { ...card.effect }
      let text = card.text
      for (const [spaceIndex, replacement] of Object.entries(names)) {
        const originalName = SPACES[Number(spaceIndex)]?.name
        if (originalName) text = text.replaceAll(originalName, replacement)
      }
      return { id: `${deck}-${String(index + 1).padStart(2, '0')}`, text: cardTexts?.[deck]?.[index] ?? text, effect }
    })
  const colourGroups = Object.fromEntries(groupNames.map((group) => [
    group,
    spaces.flatMap(({ id: spaceId, space }) => space.type === 'property' && space.group === group ? [spaceId] : []),
  ])) as unknown as Record<PropertyGroup, readonly SpaceId[]>
  const corners = Object.fromEntries(
    (['go', 'jail', 'freeParking', 'goToJail'] as const).map((kind: CornerKind) => [
      kind,
      spaces.find(({ space }) => space.type === 'corner' && space.kind === kind)!.id,
    ]),
  ) as Record<CornerKind, SpaceId>
  const propertyRents = Object.fromEntries(
    SPACES.flatMap((space, index) => space.type === 'property'
      ? [[SPACE_IDS[index], PROPERTY_RENT[index]]]
      : []),
  )
  const decks: EditionDecks = { chance: cards('chance'), communityChest: cards('communityChest') }
  return {
    id, name, description: { short: description }, currency, spaces, colourGroups, corners,
    pricing: {
      mode: 'custom',
      propertyRents,
      railroadRents: RAILROAD_RENT,
      utilityMultipliers: UTILITY_MULTIPLIERS,
      houseCosts: HOUSE_COST_BY_GROUP,
    },
    mortgage: { valueRatio: 0.5, interestRate: 0.1, rounding: 'ceil' },
    economy: {
      startingCash: 1500, goSalary: 200, jailBail: 50,
      incomeTax: 200, luxuryTax: 100, repairs: { house: 25, hotel: 100 },
    },
    decks,
  }
}
