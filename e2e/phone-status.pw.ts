import { test, expect } from './fixtures'

// On phones a card above the board shows every player's cash, and the board centre the turn, the space, the dice and the latest event.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // 1 + 3 lands on Income Tax: no decision, and the cash changes.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

      test('four players fit above the board and the board centre keeps clear of the spaces', async ({ game, page }) => {
        void game // installs the deterministic dice before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__add-player').click()
          await page.locator('.setup__add-player').click()
          await page.locator('form.setup input[type="text"]').first().fill('Aleksandra Konstancja')
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          await page.locator('.mobile-action-bar__actions > button').first().click()
          await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
          const status = page.locator('.phone-status')
          await expect(page.locator('.player-hud').getByRole('listitem'), label).toHaveCount(4)
          await expect(status.locator('.die').nth(1), label).toHaveAttribute('data-value', '3')
          await expect(page.locator('.game-notification'), label).toBeVisible()

          const layout = await page.evaluate(() => {
            const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
            const centre = rect('.board__center')
            const status = document.querySelector('.phone-status')!
            const parts = Array.from(status.children).map((child) => child.getBoundingClientRect())
            return {
              inside: parts.every((part) => part.left >= centre.left && part.right <= centre.right && part.top >= centre.top && part.bottom <= centre.bottom),
              diceCovered: rect('.game-notification').top < rect('.phone-status .dice').bottom,
              amountsCut: Array.from(document.querySelectorAll('.player-hud__cash')).some((amount) => amount.scrollWidth > amount.clientWidth + 1),
            }
          })
          expect(layout, label).toEqual({ inside: true, diceCovered: false, amountsCut: false })

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          for (const part of ['.phone-status', '.player-hud']) {
            const audit = await page.evaluate((selector) => (window as unknown as AxeWindow).axe.run(selector), part)
            expect(audit.violations.map((violation) => violation.id), `${label}: ${part}`).toEqual([])
          }
        }
      })
    })
  }
}

test.describe('phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, e2eConfig: { dice: [1, 3] } })

  test('the dice are visible beside the panel', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await expect(page.locator('.phone-status .die').first()).toBeVisible()
    await expect(page.locator('.phone-status .die').first()).toHaveAttribute('data-value', '1')
    await expect(page.getByRole('list', { name: 'Players’ cash' })).toHaveCount(1)
  })
})
