import { describe, expect, it } from 'vitest'
import { EDITIONS } from '../editions'
import { getCardText } from './cardText'

const decks = ['chance', 'communityChest'] as const
const languages = ['en', 'pl', 'es'] as const

describe('getCardText', () => {
  it('names the target space as the board of each edition does, in every language', () => {
    for (const edition of [EDITIONS.usa, EDITIONS.europe]) {
      for (const language of languages) {
        edition.decks.chance.forEach(({ effect }, cardId) => {
          if (effect.type !== 'moveTo') return
          const target = edition.spaces.find(({ id }) => id === effect.spaceId)!.space.name
          expect(getCardText(edition, 'chance', cardId, language), `${edition.id} ${language}`).toContain(target)
        })
      }
    }
    expect(getCardText(EDITIONS.europe, 'chance', 1, 'pl')).toBe('Przejdź na pole Venice.')
    expect(getCardText(EDITIONS.usa, 'chance', 11, 'es')).toBe('Haz un viaje hasta Reading Railroad.')
  })

  it('calls the first space what the board calls it, also on the way to Jail', () => {
    for (const language of languages) for (const cardId of [0, 9]) {
      expect(getCardText(EDITIONS.europe, 'chance', cardId, language)).toMatch(/\bSTART\b/)
      expect(getCardText(EDITIONS.europe, 'chance', cardId, language)).not.toMatch(/\bGO\b|SALIDA/)
      expect(getCardText(EDITIONS.usa, 'chance', cardId, language)).toMatch(/\bGO\b/)
    }
  })

  it('leaves no unfilled placeholder and no foreign space name on any card', () => {
    for (const edition of Object.values(EDITIONS)) for (const language of languages) for (const deck of decks) {
      edition.decks[deck].forEach((_, cardId) => {
        const text = getCardText(edition, deck, cardId, language)
        expect(text).not.toBe('')
        expect(text).not.toMatch(/[{}]/)
        if (edition.id !== 'usa') expect(text).not.toMatch(/Illinois|Charles|Reading|Boardwalk|\$/)
      })
    }
  })

  it('keeps the Polish cards of the Polish edition and answers an unknown card with nothing', () => {
    expect(getCardText(EDITIONS.poland, 'chance', 1, 'en')).toBe('Przejdź na Kielce.')
    expect(getCardText(EDITIONS.poland, 'chance', -1, 'en')).toBe('')
  })
})
