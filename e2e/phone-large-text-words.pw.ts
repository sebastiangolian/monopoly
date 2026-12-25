import type { Locator } from '@playwright/test'
import { test, expect } from './fixtures'

// With the browser's text enlarged to 150% the narrow headings broke in the middle of a word and the
// dice of the Jail sheet left the screen.

/** Words of the headings that are spread over two lines. */
const brokenWords = (sheet: Locator) => sheet.evaluate((element) => {
  const broken: string[] = []
  for (const heading of element.querySelectorAll('h2, h3, legend')) {
    if (!heading.checkVisibility()) continue
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const word of node.textContent!.matchAll(/\S+/g)) {
        const range = document.createRange()
        range.setStart(node, word.index)
        range.setEnd(node, word.index + word[0].length)
        if (new Set(Array.from(range.getClientRects()).map((box) => Math.round(box.top))).size > 1) broken.push(word[0])
      }
    }
  }
  return broken
})

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 740 }, { width: 412, height: 870 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es']) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true })
      test.beforeEach(async ({ page }) => {
        const session = await page.context().newCDPSession(page)
        await session.send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      })

      test.describe('with properties', () => {
        test.use({ e2eConfig: { propertyOwners: { 1: 0, 3: 0, 6: 1, 8: 1 } } })
        test('the trade form and the details of a space keep words whole', async ({ game, page }) => {
          void game
          await page.goto('/')
          await page.locator('.setup__start').tap()
          await page.locator('.space').nth(1).locator('.space__details-trigger').tap()
          const details = page.locator('.space-dialog')
          await expect(details).toBeVisible()
          expect(await brokenWords(details)).toEqual([])
          await page.keyboard.press('Escape')
          await page.locator('.mobile-action-bar__trade').tap()
          const trade = page.locator('[data-game-sheet=trade-create]')
          await expect(trade).toBeVisible()
          expect(await brokenWords(trade)).toEqual([])
          const amounts = trade.locator('.trade-form__cash > input')
          for (let index = 0; index < await amounts.count(); index++) {
            const hidden = await amounts.nth(index).evaluate((input: HTMLInputElement) => {
              const style = getComputedStyle(input)
              const pen = document.createElement('canvas').getContext('2d')!
              pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
              return pen.measureText('12345').width - (input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight))
            })
            expect(hidden, 'width missing for five digits').toBeLessThanOrEqual(0)
          }
          // A long street may be hyphenated once, not taken apart.
          const apart = await trade.locator('.trade-form__chips .trade-form__chip').evaluateAll((chips) => chips.filter((chip) => {
            const range = document.createRange()
            range.selectNodeContents(chip)
            const lines = new Set(Array.from(range.getClientRects()).filter((box) => box.height > 8 && box.height < 40).map((box) => Math.round(box.top)))
            return lines.size > 3
          }).map((chip) => chip.textContent))
          expect(apart).toEqual([])
        })
      })

      test.describe('in Jail', () => {
        test.use({ e2eConfig: { playerPositions: [27, 0], dice: [1, 2, 1, 3] } })
        test('shows every pair of dice', async ({ game, page }) => {
          void game
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await page.goto('/')
          await page.locator('.setup__start').tap()
          const jail = page.locator('[data-game-sheet=jail]')
          await expect(async () => {
            if (!await jail.isVisible()) await page.locator('.mobile-action-bar__actions > button').first().tap({ timeout: 1000 })
            await expect(jail).toBeVisible({ timeout: 1500 })
          }).toPass({ timeout: 20000 })
          const outside = await jail.locator('.panel__jail-dice svg').evaluateAll((dice) => dice.filter((die) => die.getBoundingClientRect().right > innerWidth).length)
          expect(outside).toBe(0)
          expect(await brokenWords(jail)).toEqual([])
        })
      })
    })
  }
}
