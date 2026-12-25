import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// A turn played with the keyboard only: the focus used to fall back to the start of the page.

const primary = (page: Page) => page.locator('.mobile-action-bar__actions > button').first()

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 3, 1, 3, 1, 2] } })

    test('the focus follows the next step', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').focus()
      await page.keyboard.press('Enter')
      await expect(primary(page)).toBeFocused()
      await page.keyboard.press('Enter')
      const purchase = page.locator('[data-game-sheet=purchase]')
      await expect(purchase.getByRole('button').first()).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(purchase).toHaveCount(0)
      await expect(primary(page)).toHaveText('End turn')
      await expect(primary(page)).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(primary(page)).toHaveText('Roll dice')
      await expect(primary(page)).toBeFocused()
    })

    test('it waits on the action bar for a computer and comes back', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await page.locator('.setup__start').focus()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      const purchase = page.locator('[data-game-sheet=purchase]')
      await expect(purchase.getByRole('button').first()).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(primary(page)).toHaveText('End turn')
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(page.locator('.mobile-action-bar--computer')).toBeFocused()
      await expect(primary(page)).toHaveText('Roll dice', { timeout: 20000 })
      await expect(primary(page)).toBeFocused()
    })

    test('it leaves a player alone who reads another tab', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await page.locator('.setup__start').tap()
      await primary(page).tap()
      await page.locator('[data-game-sheet=purchase]').getByRole('button').first().tap()
      await expect(primary(page)).toHaveText('End turn')
      await page.waitForTimeout(600)
      await primary(page).tap()
      await page.locator('#mobile-tab-log').focus()
      await expect(primary(page)).toHaveText('Roll dice', { timeout: 20000 })
      await expect(page.locator('#mobile-tab-log')).toBeFocused()
    })
  })
}
