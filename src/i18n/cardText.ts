import { formatCardCurrency } from '../editions/format'
import type { Edition } from '../editions/types'
import type { DeckName } from '../game/state'
import type { Language } from '.'
import { getUi } from './ui'

/**
 * The words of a card as the player reads them: in the interface language, with the edition's currency and the
 * name of the target space as the board shows it. The Polish edition keeps its own Polish cards in every language.
 */
export function getCardText(edition: Edition, deck: DeckName, cardId: number, language: Language): string {
  const card = edition.decks[deck][cardId]
  if (!card) return ''
  const { effect } = card
  const target = effect.type === 'moveTo' ? edition.spaces.find(({ id }) => id === effect.spaceId)?.space.name ?? '' : ''
  const text = edition.id === 'poland' ? card.text : getUi(language).cards[deck][cardId] ?? card.text
  return formatCardCurrency(text.replace('{space}', () => target), edition, language)
}
