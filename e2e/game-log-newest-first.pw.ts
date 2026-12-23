import { test, expect } from './fixtures'

// The Log tab lists the newest event first.

const locales = [
  { code: 'en', label: 'Game events, newest first' },
  { code: 'pl', label: 'Zdarzenia gry, od najnowszych' },
  { code: 'es', label: 'Eventos de la partida, del más reciente al más antiguo' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    // 1 + 2 lands on an unowned street; the roll and the move come after the game start.
    test.use({ viewport, e2eConfig: { dice: [1, 2] } })

    test('the log shows the newest event first in every language and edition', async ({ game, page }) => {
      void game // installs the deterministic dice before the app loads
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await page.locator('#mobile-tab-log').click()
          const roll = viewport.width > 900
            ? page.locator('.board-center-actions__buttons button').first()
            : page.locator('.mobile-action-bar__actions button').first()
          await roll.click()
          await expect(page.locator('[data-game-sheet="purchase"]'), `${label}: roll finished`).toBeVisible({ timeout: 8_000 })

          const list = page.getByRole('list', { name: locale.label })
          await expect(list, `${label}: log list`).toBeVisible()
          const ids = await list.locator('.game-log__meta').allInnerTexts()
          const numbers = ids.map((text) => Number(text.match(/#(\d+)/)?.[1]))
          expect(numbers.length, `${label}: ${ids.join(' | ')}`).toBeGreaterThanOrEqual(3)
          expect(numbers, `${label}: newest first`).toEqual([...numbers].sort((a, b) => b - a))
          expect(numbers.at(-1), `${label}: game start last`).toBe(1)
        }
      }
    })
  })
}
