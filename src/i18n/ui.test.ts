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
})
