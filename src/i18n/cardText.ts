import { formatCardCurrency } from '../editions/format'
import type { Edition } from '../editions/types'
import type { DeckName } from '../game/state'
import type { Language } from '.'
import { getUi } from './ui'

/**
 * The words of a card as the player reads them: in the interface language, with the edition's currency and the
 * names of the target space and of GO as the board shows them. The Polish edition keeps its own Polish cards in every language.
 */
export function getCardText(edition: Edition, deck: DeckName, cardId: number, language: Language): string {
  const card = edition.decks[deck][cardId]
  if (!card) return ''
  const { effect } = card
  const target = effect.type === 'moveTo' ? edition.spaces.find(({ id }) => id === effect.spaceId)?.space.name ?? '' : ''
  const text = (edition.base ?? edition.id) === 'poland' ? card.text : getUi(language).cards[deck][cardId] ?? card.text
  return formatCardCurrency(text.replace('{space}', () => target).replace('{start}', () => edition.spaces[0].space.name), edition, language)
}
