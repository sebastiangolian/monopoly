import { test, expect } from './fixtures'

// The browser's own text size, as people set it who need larger letters: bidding and dropping out
// were below the edge of the screen.

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 740 }, { width: 412, height: 870 }]) {
  for (const size of [16, 20, 24]) {
    for (const locale of ['en', 'pl', 'es']) {
      test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

        test(`the auction fits with text of ${size}px`, async ({ game, page }) => {
          void game
          const session = await page.context().newCDPSession(page)
          await session.send('Page.setFontSizes', { fontSizes: { standard: size } })
          await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
          await page.goto('/')
          await page.locator('.setup__start').tap()
          await page.locator('.mobile-action-bar__actions > button').first().tap()
          await page.locator('[data-game-sheet=purchase]').getByRole('button').last().tap()
          const auction = page.locator('[data-game-sheet=auction]')
          await expect(auction).toBeVisible()
          await expect.poll(() => auction.evaluate((sheet) => sheet.getAnimations().length)).toBe(0)
          const layout = await auction.evaluate((sheet) => {
            const buttons = Array.from(sheet.querySelectorAll('button'))
            return {
              below: buttons.some((button) => button.getBoundingClientRect().bottom > innerHeight),
              scrolls: sheet.scrollHeight > sheet.clientHeight + 1,
              low: buttons.some((button) => button.getBoundingClientRect().height < 44),
              cut: buttons.some((button) => button.scrollWidth > button.clientWidth + 1),
              broken: Array.from(sheet.querySelectorAll('.panel__auction-raises strong')).some((raise) => raise.getClientRects().length > 1),
            }
          })
          expect(layout).toEqual({ below: false, scrolls: false, low: false, cut: false, broken: false })
        })
      })
    }
  }
}
