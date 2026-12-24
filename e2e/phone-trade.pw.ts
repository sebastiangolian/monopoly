import { test, expect } from './fixtures'

// The phone trade form shows both sides next to each other; the title and the send button stay in view.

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
      // Enough properties on the first side to scroll the form.
      const propertyOwners = Object.fromEntries([1, 3, 5, 6, 8, 9, 11, 13, 14, 15].map((index) => [index, 0]).concat([[21, 1], [23, 1], [32, 2]]))
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners } })

      test('a trade is put together with taps and reaches the other player', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        // Without the opening animation: a tap must not hit a sheet that is still moving.
        await page.emulateMedia({ reducedMotion: 'reduce' })
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__add-player').click()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await page.locator('.mobile-action-bar__trade').tap()

          const form = page.locator('[data-game-sheet="trade-create"]')
          const send = form.locator('button[type="submit"]')
          await expect(form.getByRole('radio'), label).toHaveCount(2)
          await expect(send, `${label}: nothing chosen yet`).toBeDisabled()
          await form.locator('.trade-form__partner').nth(1).tap()
          const sides = form.locator('.trade-form__sides fieldset')
          await expect(sides.nth(1).locator('.trade-form__chip'), `${label}: the chosen player's properties`).toHaveCount(1)

          const layout = await form.evaluate((sheet) => {
            const [give, receive] = Array.from(sheet.querySelectorAll('.trade-form__sides fieldset')).map((side) => side.getBoundingClientRect())
            return {
              sideBySide: Math.abs(give.top - receive.top) <= 1 && give.right <= receive.left,
              overflow: sheet.scrollWidth > sheet.clientWidth + 1 || Array.from(sheet.querySelectorAll('.trade-form__chip')).some((chip) => chip.scrollWidth > chip.clientWidth + 1),
              small: Array.from(sheet.querySelectorAll('.trade-form__chip, button')).filter((target) => target.getBoundingClientRect().height < 44).length,
            }
          })
          expect(layout, `${label}: ${JSON.stringify(layout)}`).toEqual({ sideBySide: true, overflow: false, small: 0 })

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="trade-create"]'))
          expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])

          await sides.nth(1).locator('.trade-form__chip').tap()
          await sides.nth(0).locator('.trade-form__chip').last().tap()
          await expect(send, `${label}: send button after scrolling`).toBeInViewport({ ratio: 1 })
          await expect(form.locator('.mobile-game-sheet__close'), `${label}: close button after scrolling`).toBeInViewport({ ratio: 1 })
          await send.tap()
          const offer = page.locator('[data-game-sheet="trade-confirmation"]')
          await expect(offer, label).toBeVisible()
          await expect(offer.locator('.panel__trade-handover-piece'), label).toHaveAttribute('data-player-number', '3')
          await offer.locator('.panel__trade-reveal').tap()
          await expect(offer.locator('.panel__trade-sides > section').first().locator('.trade-assets__deed'), label).toHaveCount(1)
          await expect(offer.locator('.panel__trade-sides > section').last().locator('.trade-assets__deed'), label).toHaveCount(1)
          await expect(offer.locator('.panel__trade-actions button').first(), label).toBeInViewport({ ratio: 1 })
        }
      })
    })
  }
}
