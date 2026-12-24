import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The cover screens of folding phones are 280 and 344 px wide. Amounts and names must stay whole there.

const owned = {
  propertyOwners: { 1: 0, 11: 0, 39: 0, 5: 1, 6: 1, 9: 1, 34: 1 },
  playerCash: [12840, 12840],
  playerPositions: [20, 0],
  dice: [1, 2] as [number, number],
} as const

/** Words that the browser had to cut in two without a hyphen, and texts wider than their box. */
const brokenTexts = (page: Page, root: string) => page.locator(root).evaluate((sheet) => {
  const broken: string[] = []
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const element = node.parentElement!
    // Texts for screen readers only are squeezed into one pixel.
    if (!element.checkVisibility() || element.clientWidth === 1) continue
    for (const match of node.data.matchAll(/[^\s\u00ad]+/g)) {
      const range = document.createRange()
      range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length)
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 1)
      if (new Set(rects.map((rect) => Math.round(rect.top))).size > 1) broken.push(match[0])
    }
  }
  return broken
})

for (const viewport of [{ width: 280, height: 653 }, { width: 344, height: 882 }, { width: 360, height: 640 }, { width: 390, height: 740 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: owned })

    test('the trade shows the whole amount and whole names', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      await page.locator('.mobile-action-bar__trade').tap()
      const cash = page.locator('#trade-offer-cash')
      await cash.fill('12840')
      expect(await cash.evaluate((input: HTMLInputElement) => input.scrollWidth - input.clientWidth), 'the amount is cut').toBeLessThanOrEqual(0)
      const box = (await cash.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(48)
      expect(await brokenTexts(page, '[data-game-sheet="trade-create"]')).toEqual([])
    })

    test('the auction shows whole names', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      await page.locator('.mobile-action-bar__actions button').first().tap()
      await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').tap()
      const auction = page.locator('[data-game-sheet="auction"]')
      await expect(auction).toBeInViewport({ ratio: 1 })
      expect(await brokenTexts(page, '[data-game-sheet="auction"]')).toEqual([])
    })
  })
}
