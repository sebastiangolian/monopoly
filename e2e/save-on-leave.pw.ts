import { test, expect } from './fixtures'

// Leaving the app (tab hidden or page closed) saves the current game, and the game resumes from it.

const SAVE_KEY = 'monopoly.game.save'
const locales = [
  { code: 'en', resume: 'Resume game' },
  { code: 'pl', resume: 'Wznów grę' },
  { code: 'es', resume: 'Reanudar partida' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: { dice: [1, 2] } })

    // A test for every language: nine games in one test take longer than its 30 seconds on a slow machine.
    for (const locale of locales) {
      test(`${locale.code} › hiding the tab or closing the page saves the game in every edition`, async ({ game, page }) => {
        void game // installs the deterministic dice before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.evaluate((key) => localStorage.removeItem(key), SAVE_KEY)
          await page.reload()
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          const roll = viewport.width > 900
            ? page.locator('.mobile-action-bar__actions > button').first()
            : page.locator('.mobile-action-bar__actions button').first()
          await roll.click()
          await expect(page.locator('[data-game-sheet="purchase"]'), `${label}: rolled`).toBeVisible({ timeout: 8_000 })

          // Drop the save, then leave: hiding the tab must write it back.
          const hidden = await page.evaluate((key) => {
            localStorage.removeItem(key)
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
            document.dispatchEvent(new Event('visibilitychange'))
            return localStorage.getItem(key)
          }, SAVE_KEY)
          expect(hidden, `${label}: saved when hidden`).not.toBeNull()
          expect(JSON.parse(hidden!).game.players[0].position, `${label}: latest position`).toBe(3)

          const closed = await page.evaluate((key) => {
            localStorage.removeItem(key)
            window.dispatchEvent(new PageTransitionEvent('pagehide'))
            return localStorage.getItem(key)
          }, SAVE_KEY)
          expect(closed, `${label}: saved on page close`).not.toBeNull()

          await page.reload()
          await page.getByRole('button', { name: locale.resume }).click()
          await expect(page.locator('[data-game-sheet="purchase"]'), `${label}: resumed at the purchase decision`).toBeVisible()
        }
      })
    }
  })
}
