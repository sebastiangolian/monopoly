import { test, expect } from './fixtures'

// The browser's own text size, as people set it who need larger letters: passing, bidding and
// dropping out were below the edge of the screen.

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 740 }, { width: 412, height: 870 }, { width: 740, height: 360 }, { width: 844, height: 390 }]) {
  for (const size of [16, 20, 24]) {
    for (const locale of ['en', 'pl', 'es']) {
      test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

        test(`the purchase and the auction fit with text of ${size}px`, async ({ game, page }) => {
          void game
          const session = await page.context().newCDPSession(page)
          await session.send('Page.setFontSizes', { fontSizes: { standard: size } })
          await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
          await page.goto('/')
          await page.locator('.setup__start').tap()
          await page.locator('.mobile-action-bar__actions > button').first().tap()
          for (const kind of ['purchase', 'auction']) {
            const sheet = page.locator(`[data-game-sheet=${kind}]`)
            await expect(sheet).toBeVisible()
            await expect.poll(() => sheet.evaluate((element) => element.getAnimations().length)).toBe(0)
            const layout = await sheet.evaluate((element) => {
              const buttons = Array.from(element.querySelectorAll('button'))
              return {
                below: buttons.some((button) => button.getBoundingClientRect().bottom > innerHeight),
                scrolls: element.scrollHeight > element.clientHeight + 1,
                low: buttons.some((button) => button.getBoundingClientRect().height < 44),
                cut: buttons.some((button) => button.scrollWidth > button.clientWidth + 1),
              }
            })
            expect(layout, kind).toEqual({ below: false, scrolls: false, low: false, cut: false })
            if (kind === 'purchase') await sheet.getByRole('button').last().tap()
          }
        })
      })
    }
  }
}
