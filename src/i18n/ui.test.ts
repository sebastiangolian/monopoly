import { describe, expect, it } from 'vitest'
import { CARDS } from '../game/cards'
import { ui } from './ui'

function keys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => typeof entry === 'object' && entry !== null ? keys(entry) : [])
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, child]) => [
    key,
    ...(typeof child === 'object' && child !== null ? keys(child) : []),
  ])
}


function leafStrings(value: unknown, prefix = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[prefix, value]]
  if (Array.isArray(value)) return value.flatMap((entry, index) => leafStrings(entry, `${prefix}[${index}]`))
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, child]) =>
    leafStrings(child, prefix ? `${prefix}.${key}` : key),
  )
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\\{([a-zA-Z][a-zA-Z0-9_]*)\\}/g)]
    .map((match) => match[1])
    .sort()
}

describe('UI and card translations', () => {
  it('keeps the same UI translation keys in all supported languages', () => {
    expect(keys(ui.pl).sort()).toEqual(keys(ui.en).sort())
    expect(keys(ui.es).sort()).toEqual(keys(ui.en).sort())
  })

  it('translates every Chance and Community Chest card', () => {
    for (const language of ['en', 'pl', 'es'] as const) {
      expect(ui[language].cards.chance).toHaveLength(CARDS.chance.length)
      expect(ui[language].cards.communityChest).toHaveLength(CARDS.communityChest.length)
      expect([...ui[language].cards.chance, ...ui[language].cards.communityChest].every((text) => text.trim().length > 0)).toBe(true)
    }
  })

  it('provides non-empty UI strings and matching interpolation placeholders in every language', () => {
    const english = new Map(leafStrings(ui.en).map(([key, value]) => [key, placeholders(value)]))
    for (const language of ['en', 'pl', 'es'] as const) {
      for (const [key, value] of leafStrings(ui[language])) {
        expect(value.trim(), `${language}: ${key}`).not.toBe('')
        expect(placeholders(value), `${language}: ${key}`).toEqual(english.get(key))
      }
    }
  })

  it('keeps every translated card aligned with the stable domain card order', () => {
    for (const language of ['en', 'pl', 'es'] as const) {
      for (const deck of ['chance', 'communityChest'] as const) {
        expect(ui[language].cards[deck]).toHaveLength(CARDS[deck].length)
        expect(ui[language].cards[deck].every((text) => text.trim().length > 0)).toBe(true)
      }
    }
  })

})
