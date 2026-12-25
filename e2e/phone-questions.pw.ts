import { test, expect } from './fixtures'

// "Restart?" and "Declare bankruptcy?" can be answered with a tap in every phone layout.

for (const viewport of [{ width: 360, height: 560 }, { width: 390, height: 740 }, { width: 640, height: 360 }, { width: 844, height: 390 }, { width: 841, height: 673 }, { width: 1080, height: 810 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 2], playerCash: [10, 1500], propertyOwners: { 3: 1, 1: 1, 5: 0 }, buildings: { 1: 2, 3: 2 } } })

    test('the question about a restart', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      await page.locator('.header__settings-button').tap()
      await page.locator('.header__restart').tap()
      const question = page.getByRole('alertdialog')
      await expect(question).toBeInViewport({ ratio: 1 })
      await question.getByRole('button', { name: 'Cancel' }).tap({ timeout: 3_000 })
      await expect(question).toHaveCount(0)
      await expect(page.locator('.board')).toBeVisible()
    })

    test('the question about bankruptcy, also from the Properties tab', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      await page.locator('.mobile-action-bar__actions > button').first().tap()
      await expect(page.locator('[data-game-sheet="debt"]')).toBeVisible({ timeout: 8_000 })
      await page.locator('.panel__debt-manage').tap()
      await expect(page.locator('#mobile-tab-properties')).toHaveAttribute('aria-selected', 'true')
      // The narrowest bars have no room for these words; the sheet holds the button there.
      const narrow = viewport.width === 640
      if (narrow) await page.locator('#mobile-tab-game').tap()
      await page.locator(narrow ? '[data-game-sheet="debt"]' : '.mobile-action-bar').getByRole('button', { name: /Declare bankruptcy/ }).tap()
      const question = page.getByRole('alertdialog')
      await expect(question).toBeInViewport({ ratio: 1 })
      await question.getByRole('button', { name: 'Cancel' }).tap({ timeout: 3_000 })
      await expect(question).toHaveCount(0)
    })
  })
}
