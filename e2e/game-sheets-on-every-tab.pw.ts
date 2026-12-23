import { test, expect } from './fixtures'

// A dialog that follows a roll (here: buy the property) opens whichever panel tab is selected.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const tabs = ['players', 'properties', 'log'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    // 1 + 2 lands on space 3, an unowned street, so the purchase dialog follows the roll.
    test.use({ viewport, e2eConfig: { dice: [1, 2] } })

    test('the purchase dialog opens on the Players, Properties and Log tabs', async ({ game, page }) => {
      void game // installs the deterministic dice before the app loads
      for (const [localeIndex, locale] of locales.entries()) {
        for (const tab of tabs) {
          const edition = editions[(localeIndex + tabs.indexOf(tab)) % editions.length]
          const label = `${viewport.width} ${locale}/${edition} ${tab} tab`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          await page.locator(`#mobile-tab-${tab}`).click()
          await expect(page.locator(`#mobile-tab-${tab}`)).toHaveAttribute('aria-selected', 'true')
          const roll = viewport.width > 900
            ? page.locator('.board-center-actions__buttons button').first()
            : page.locator('.mobile-action-bar__actions button').first()
          await roll.click()

          const dialog = page.locator('[data-game-sheet="purchase"]')
          await expect(dialog, `${label}: purchase dialog`).toBeVisible({ timeout: 8_000 })
          const box = await dialog.boundingBox()
          expect(box && box.width > 0 && box.height > 0, `${label}: dialog has no size`).toBe(true)
          await expect(page.locator(`#mobile-tab-${tab}`), `${label}: tab kept`).toHaveAttribute('aria-selected', 'true')
        }
      }
    })
  })
}
