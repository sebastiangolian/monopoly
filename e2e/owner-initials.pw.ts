import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Ownership badges show the owner's initials (first three characters of the name) on every side of the board.

const SHOTS = process.env.OWNER_INITIALS_SHOTS
const locales = [
  { code: 'en', defaults: ['Pl1', 'Pl2', 'Pl3', 'Pl4'], add: 'Add player' },
  { code: 'pl', defaults: ['Gr1', 'Gr2', 'Gr3', 'Gr4'], add: 'Dodaj gracza' },
  { code: 'es', defaults: ['Ju1', 'Ju2', 'Ju3', 'Ju4'], add: 'Añadir jugador' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const
// A railroad and one street per side (bottom, left, top, right); badges are read in board order 1, 5, 11, 21, 31.
const owned = { 1: 0, 11: 1, 21: 2, 31: 3, 5: 0 } as const

async function badges(page: Page) {
  return page.evaluate((indices) => indices.map((index) => {
    const space = document.querySelectorAll('.space')[index]
    const badge = space.querySelector<HTMLElement>('.space__ownership')!
    const box = badge.getBoundingClientRect()
    const spaceBox = space.getBoundingClientRect()
    return {
      index,
      text: badge.querySelector('.space__ownership-initials')?.textContent,
      inside: box.left >= spaceBox.left - 1 && box.right <= spaceBox.right + 1 && box.top >= spaceBox.top - 1 && box.bottom <= spaceBox.bottom + 1,
      clipped: badge.scrollWidth > badge.clientWidth + 1 || badge.scrollHeight > badge.clientHeight + 1,
    }
  }), Object.keys(owned).map(Number))
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: { propertyOwners: owned } })

    test('default player names get distinct initials in every language and edition', async ({ game, page }) => {
      void game // installs the owners before the app loads
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.getByRole('button', { name: locale.add }).click()
          await page.getByRole('button', { name: locale.add }).click()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          const result = await badges(page)
          expect(result.map((badge) => badge.text), `${label}: ${JSON.stringify(result)}`).toEqual([locale.defaults[0], locale.defaults[0], locale.defaults[1], locale.defaults[2], locale.defaults[3]])
          expect(result.filter((badge) => !badge.inside || badge.clipped), `${label}: badge outside its space or clipped`).toEqual([])
          if (SHOTS && locale.code === 'pl' && edition === 'poland') await page.screenshot({ path: `${SHOTS}/default-${viewport.width}.png` })
        }
      }
    })

    test('custom names show their first three letters', async ({ game, page }) => {
      await game.startGame({ players: ['Anna', 'Bartek', 'Celina', 'Darek'] })
      const result = await badges(page)
      expect(result.map((badge) => badge.text), JSON.stringify(result)).toEqual(['Ann', 'Ann', 'Bar', 'Cel', 'Dar'])
      expect(result.filter((badge) => !badge.inside || badge.clipped)).toEqual([])
      await expect(page.locator('.space').nth(1).locator('.space__ownership')).toHaveAttribute('aria-label', /Anna/)
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/custom-${viewport.width}.png` })
    })
  })
}
