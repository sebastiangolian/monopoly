import { test, expect } from './fixtures'

// With enlarged browser text the main button broke into three lines and left the bar, and the longest tab
// label ran into its neighbours.

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 740 }, { width: 412, height: 870 }, { width: 844, height: 390 }]) {
  for (const size of [20, 24]) {
    for (const locale of ['en', 'pl', 'es']) {
      test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

        test(`the action bar and the tabs hold text of ${size}px`, async ({ game, page }) => {
          void game
          const session = await page.context().newCDPSession(page)
          await session.send('Page.setFontSizes', { fontSizes: { standard: size } })
          await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
          await page.goto('/')
          await page.locator('.setup__player-name').first().fill('Aleksandra')
          await page.locator('.setup__start').tap()
          const layout = () => page.evaluate(() => {
            const bar = document.querySelector('.mobile-action-bar')!.getBoundingClientRect()
            const text = (element: Element) => {
              const range = document.createRange()
              range.selectNodeContents(element)
              return range.getBoundingClientRect()
            }
            const tabs = Array.from(document.querySelectorAll('.mobile-panel-tabs button')).map(text)
            return {
              outside: Array.from(document.querySelectorAll('.mobile-action-bar__actions > button')).some((button) => {
                const box = button.getBoundingClientRect()
                return box.top < bar.top - 1 || box.bottom > bar.bottom + 1 || box.right > innerWidth || button.scrollWidth > button.clientWidth + 1
              }),
              tabsTouch: tabs.some((tab, index) => tab.left < 0 || tab.right > innerWidth || (index > 0 && tab.left < tabs[index - 1].right + 1)),
            }
          })
          expect(await layout(), 'before the roll').toEqual({ outside: false, tabsTouch: false })
          await page.locator('.mobile-action-bar__actions > button').first().tap()
          await expect(page.locator('.mobile-action-bar__actions > button').first()).not.toHaveAttribute('aria-disabled', 'true')
          expect(await layout(), 'after the roll').toEqual({ outside: false, tabsTouch: false })
        })
      })
    }
  }
}
