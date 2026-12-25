import { test, expect } from './fixtures'

// An unfolded phone and a small tablet show the phone layout: the whole turn on one screen.
// Upright the actions and the tabs are under the board, on its side they are beside it.

for (const viewport of [{ width: 673, height: 841 }, { width: 673, height: 730 }, { width: 600, height: 960 }, { width: 820, height: 1106 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

    test('a turn needs no scrolling', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      for (const part of ['.phone-status', '.board', '.mobile-action-bar', '.mobile-panel-tabs']) {
        await expect(page.locator(part), part).toBeInViewport({ ratio: 1 })
      }
      const board = (await page.locator('.board').boundingBox())!
      expect(board.width, 'the board uses the whole width').toBeGreaterThan(viewport.width - 24)

      await page.locator('.space').nth(3).locator('.space__details-trigger').tap()
      const dialog = page.locator('.space-dialog')
      await expect(dialog).toBeInViewport({ ratio: 1 })
      const box = (await dialog.boundingBox())!
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2), 'the details are in the middle').toBeLessThanOrEqual(1)
      await dialog.locator('.space-dialog__close').tap()

      await page.locator('.mobile-action-bar__actions button').first().tap()
      const purchase = page.locator('[data-game-sheet="purchase"]')
      await expect(purchase).toBeInViewport({ ratio: 1 })
      await purchase.locator('.board-center-actions__secondary').tap()
      await expect(page.locator('[data-game-sheet="auction"]')).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
    })
  })
}

for (const viewport of [{ width: 841, height: 673 }, { width: 841, height: 600 }, { width: 1024, height: 768 }, { width: 1080, height: 810 }, { width: 1099, height: 1000 }]) {
  test.describe(`on its side ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

    test('the board fills the height and a turn needs no scrolling', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      for (const part of ['.player-hud', '.board', '.mobile-action-bar', '.mobile-panel-tabs']) {
        await expect(page.locator(part), part).toBeInViewport({ ratio: 1 })
      }
      const board = (await page.locator('.board').boundingBox())!
      const actions = (await page.locator('.mobile-action-bar').boundingBox())!
      expect(board.height, 'the board uses the whole height').toBeGreaterThan(viewport.height - 24)
      expect(actions.x, 'the actions are beside the board').toBeGreaterThanOrEqual(board.x + board.width)

      await page.locator('.mobile-action-bar__actions button').first().tap()
      const purchase = page.locator('[data-game-sheet="purchase"]')
      await expect(purchase).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.phone-status__dice')).toBeInViewport({ ratio: 1 })
      await purchase.locator('.board-center-actions__secondary').tap()
      await expect(page.locator('[data-game-sheet="auction"]')).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
    })
  })
}
