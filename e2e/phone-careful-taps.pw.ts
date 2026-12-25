import { test, expect } from './fixtures'

// Taps that come too fast or too late must not cost money or the turn.

test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })

test.describe('a double tap', () => {
  test.use({ e2eConfig: { propertyOwners: { 5: 0 } } })

  test('mortgages once and does not redeem at once', async ({ game, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await game.startGame()
    const cash = page.locator('.player-hud__cash').first()
    await page.locator('.board .space').nth(5).locator('.space__details-trigger').tap()
    const place = (await page.locator('.space-dialog [data-action="mortgage"]').boundingBox())!
    const tap = () => page.touchscreen.tap(place.x + place.width / 2, place.y + place.height / 2)
    await tap(); await page.waitForTimeout(120); await tap()
    await expect(page.locator('.space-dialog [data-action="unmortgage"]')).toBeVisible()
    await expect(cash).toContainText('$1,600')
    // A deliberate second tap still works.
    await page.waitForTimeout(600); await page.locator('.space-dialog [data-action="unmortgage"]').tap()
    await expect(cash).toContainText('$1,490')
    await page.locator('.space-dialog__close').tap()

    await page.waitForTimeout(600)
    await page.locator('#mobile-tab-properties').tap()
    const button = (await page.locator('.panel__property-item button:not([disabled])').first().boundingBox())!
    const tapList = () => page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2)
    await tapList(); await page.waitForTimeout(120); await tapList()
    await expect(cash).toContainText('$1,590')
  })
})

test.describe('the automatic end of a turn', () => {
  test.use({ e2eConfig: { dice: [4, 6, 1, 2], propertyOwners: { 1: 0, 3: 0 } } })

  test('waits while the details of a space are open', async ({ game, page }) => {
    await page.addInitScript(() => localStorage.setItem('monopoly-auto-end-turn', 'true'))
    await game.startGame()
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    // The piece still moves: the tap comes before there is a turn to end.
    await page.locator('.board .space').nth(1).locator('.space__details-trigger').tap()
    await expect(page.locator('.space-dialog [data-action="build-house"]')).toBeVisible({ timeout: 8_000 })
    await page.waitForTimeout(3_000)
    await expect(page.locator('.space-dialog [data-action="build-house"]')).toBeVisible()
    await expect(page.locator('.player-hud__card').first()).toHaveClass(/is-current|current/)
  })
})
