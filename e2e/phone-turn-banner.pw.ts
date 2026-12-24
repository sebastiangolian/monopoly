import { test, expect } from './fixtures'

// When the phone goes to the next player, a ribbon in their colour says whose turn it is.

test.use({ hasTouch: true, isMobile: true })

for (const viewport of [{ width: 412, height: 780 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: { dice: [1, 3, 1, 3] } })
    test('the next player is announced without covering the dice, then the table is free again', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      const action = page.locator('.mobile-action-bar__actions > button').first()
      await action.tap()
      await expect(page.locator('.game-notification')).toContainText('in income tax')
      await action.tap()

      const banner = page.locator('.turn-banner')
      await expect(banner).toHaveAttribute('data-player-number', '2')
      await expect(page.locator('.game-notification[role="status"] > .sr-only')).toContainText('Turn ended')
      const layout = await page.evaluate(() => {
        const ribbon = document.querySelector('.turn-banner')!.getBoundingClientRect()
        const centre = document.querySelector('.board__center')!.getBoundingClientRect()
        return {
          dice: Math.round(document.querySelector('.phone-status__dice')!.getBoundingClientRect().top - ribbon.bottom),
          inside: ribbon.left >= centre.left && ribbon.right <= centre.right && ribbon.top >= centre.top,
        }
      })
      expect(layout.dice, JSON.stringify(layout)).toBeGreaterThanOrEqual(0)
      expect(layout.inside, JSON.stringify(layout)).toBe(true)
      await expect(banner).toHaveCount(0, { timeout: 4_000 })
    })

    test('the dice work at once, also while the ribbon is there', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      const action = page.locator('.mobile-action-bar__actions > button').first()
      await action.tap()
      await expect(page.locator('.game-notification')).toContainText('in income tax')
      await action.tap()
      await expect(page.locator('.turn-banner')).toBeVisible()
      await page.locator('.phone-status__roll').tap({ timeout: 1_500 })
      await expect(page.locator('.game-notification')).toContainText('in income tax')
      await expect(page.locator('.turn-banner')).toHaveCount(0)
    })
  })
}
