import type { Locator } from '@playwright/test'
import { test, expect } from './fixtures'

/** Words and amounts spread over two lines; a soft hyphen is a place where a word may break. */
const broken = (sheet: Locator, selector: string, pattern: string) => sheet.locator(selector).evaluateAll((elements, source) => {
  const found: string[] = []
  for (const element of elements) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const part of node.textContent!.matchAll(new RegExp(source, 'g'))) {
        const range = document.createRange()
        range.setStart(node, part.index)
        range.setEnd(node, part.index + part[0].length)
        // The hyphen before the second half of a word belongs to the line above.
        const lines = Array.from(range.getClientRects()).filter((box) => box.width > 8).map((box) => Math.round(box.top))
        if (new Set(lines).size > 1) found.push(part[0])
      }
    }
  }
  return found
}, pattern)

const textSizes = [16, 24]
const viewports = [{ width: 280, height: 653 }, { width: 320, height: 640 }, { width: 360, height: 640 }, { width: 412, height: 870 }, { width: 640, height: 360 }, { width: 844, height: 390 }]

for (const [edition, space, from] of [['poland', 25, 22], ['usa', 9, 6], ['usa', 15, 12], ['europe', 19, 16], ['poland', 39, 36]] as const) {
  test.describe(`${edition}, space ${space}`, () => {
    test.use({ viewport: viewports[0], hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], playerPositions: [from, 0], propertyOwners: { 5: 1, 6: 1, 16: 0 }, playerCash: [12345, 1500] } })

    test('the purchase keeps the names of a group and the amounts whole', async ({ game, page }) => {
      void game
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
      const session = await page.context().newCDPSession(page)
      await page.goto('/')
      await page.locator(`input[name="board-edition"][value="${edition}"]`).evaluate((input: HTMLInputElement) => input.click())
      await page.locator('.setup__start').click()
      await page.locator('.mobile-action-bar__actions > button').first().click()
      const sheet = page.locator('[data-game-sheet=purchase]')
      await expect(sheet).toBeVisible()
      for (const size of textSizes) {
        await session.send('Page.setFontSizes', { fontSizes: { standard: size } })
        for (const viewport of viewports) {
          const label = `${viewport.width}x${viewport.height} at ${size}px`
          await page.setViewportSize(viewport)
          await expect.poll(() => broken(sheet, '.group-progress__name > span:first-child', '[^\\s\\u00ad]+'), label).toEqual([])
          expect(await broken(sheet, '.panel__purchase-cash, button', '\\d[\\d.,\\u00a0]*(?:zł|€)|[$][\\d,]+'), label).toEqual([])
          expect(await sheet.locator('.rent-strip dd').evaluateAll((amounts) => amounts.filter((amount) => amount.scrollWidth > amount.clientWidth).map((amount) => amount.textContent)), label).toEqual([])
          const smallest = await sheet.locator('.group-progress__name > span:first-child').evaluateAll((names) => Math.min(...names.map((name) => parseFloat(getComputedStyle(name).fontSize))))
          expect(smallest, label).toBeGreaterThanOrEqual(8)
          await page.screenshot({ path: `test-results/group-names-${edition}-${space}-${viewport.width}-${size}.png` })
        }
      }
    })
  })
}
