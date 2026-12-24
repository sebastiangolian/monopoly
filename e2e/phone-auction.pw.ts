import { test, expect } from './fixtures'

// The phone auction fits on one screen and raises the offer with one tap, without the keyboard.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], playerCash: [1500, 200, 1500, 1500] } })

      test('four players bid with one tap on one screen', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__add-player').click()
          await page.locator('.setup__add-player').click()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await page.locator('.mobile-action-bar__actions > button').first().tap()
          await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').tap()

          const auction = page.locator('[data-game-sheet="auction"]')
          await expect(auction, label).toBeVisible()
          expect(await page.evaluate(() => document.activeElement?.tagName), `${label}: the keyboard must not open by itself`).toBe('BUTTON')
          const layout = await auction.evaluate((sheet) => ({
            scrolls: sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1,
            bottomGap: Math.abs(window.innerHeight - sheet.getBoundingClientRect().bottom) <= 1,
            small: Array.from(sheet.querySelectorAll('button')).filter((button) => button.getBoundingClientRect().height < 44).length,
          }))
          expect(layout, label).toEqual({ scrolls: false, bottomGap: true, small: 0 })

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="auction"]'))
          expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])

          // 100 from the first player leaves the second, with 200, able to raise by 50 or 100 exactly.
          const raises = auction.locator('.panel__auction-raises button')
          await raises.nth(2).tap()
          await expect(auction.locator('.panel__auction-summary dd').first(), label).toContainText('100')
          await expect(auction.locator('.panel__auction-participants li').nth(1), label).toHaveAttribute('aria-current', 'step')
          await expect(auction.locator('.panel__auction-participants li').first(), label).toHaveAttribute('data-status', 'leading')
          const cards = await auction.locator('.panel__auction-participants li').evaluateAll((items) => items.map((item) => ({
            top: Math.round(item.getBoundingClientRect().top),
            cut: Array.from(item.querySelectorAll('.panel__auction-cash')).some((cash) => cash.scrollWidth > cash.clientWidth + 1),
          })))
          expect(cards.every((card) => card.top === cards[0].top && !card.cut), `${label}: bidders side by side with whole amounts ${JSON.stringify(cards)}`).toBe(true)
          await raises.nth(2).tap()
          await expect(auction.locator('.panel__auction-summary dd').first(), label).toContainText('200')
          for (let player = 0; player < 3; player++) await auction.locator('.panel__auction-drop').tap()
          await expect(auction, `${label}: sold`).toHaveCount(0)
        }
      })
    })
  }
}

test.describe('against a computer', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

  test('a person cannot bid for the computer', async ({ page, game }) => {
    void game
    await page.goto('/')
    await page.locator('form.setup').getByText('Computer', { exact: true }).nth(1).click()
    await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').tap()
    const auction = page.locator('[data-game-sheet="auction"]')
    const raise = auction.locator('.panel__auction-raises button').first()
    await expect(raise).toBeEnabled()
    await raise.tap()
    await expect(raise).toBeDisabled()
    await expect(auction.locator('.panel__auction-drop')).toBeDisabled()
    await expect(auction.locator('.panel__auction-hint')).toContainText('is thinking')
  })
})
