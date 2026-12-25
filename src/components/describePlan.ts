import { getEdition } from '../editions'
import type { RaisePlan } from '../game/raisePlan'
import type { GameState } from '../game/state'
import { debtPlanTexts } from '../i18n/debtPlan'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'

/** The spaces of a plan in words; several buildings of one street are counted. */
export function describePlan({ steps }: RaisePlan, game: GameState, language: Language): string {
  const texts = debtPlanTexts[language]
  const { spaces: board } = getEdition(game.editionId)
  const nameOf = (index: number) => board[index].space.name
  const mortgaged = steps.filter(({ type }) => type === 'mortgageProperty').map(({ propertyIndex }) => nameOf(propertyIndex))
  const cleared = steps.flatMap(({ type, spaces }) => type === 'sellColour' ? spaces : [])
  const sold = new Map<number, number>()
  for (const { type, spaces } of steps) if (type === 'sellBuilding') for (const index of spaces) if (!cleared.includes(index)) sold.set(index, (sold.get(index) ?? 0) + 1)
  return [
    ...(mortgaged.length ? [interpolate(texts.mortgage, { spaces: mortgaged.join(', ') })] : []),
    ...(sold.size ? [interpolate(texts.sell, { spaces: [...sold].map(([index, count]) => nameOf(index) + (count > 1 ? ` ×${count}` : '')).join(', ') })] : []),
    ...(cleared.length ? [interpolate(texts.sellAll, { spaces: cleared.map(nameOf).join(', ') })] : []),
  ].join(' ')
}
