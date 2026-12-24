import { test, expect } from './fixtures'

// Panels over the phone board: houses as pictures, the current rent marked, the log with the players' pieces.

test.use({
  viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true,
  e2eConfig: { dice: [1, 3], propertyOwners: { 1: 0, 3: 0, 6: 1 }, buildings: { 1: 2, 3: 3, 6: 'hotel' } },
})

test('properties, space details and the log are drawn, not only described', async ({ game, page }) => {
  await game.startGame()
  await page.locator('#mobile-tab-properties').tap()
  await expect(page.locator('[data-space-index="3"] .panel__property-houses .is-built')).toHaveCount(3)

  await page.locator('#mobile-tab-game').tap()
  await page.locator('.space').nth(6).locator('.space__details-trigger').tap()
  const details = page.getByRole('dialog', { name: 'Oriental Avenue' })
  await expect(details.locator('tr.is-current')).toHaveText(/Hotel\$550/)
  await page.keyboard.press('Escape')

  await game.roll()
  await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
  await page.locator('#mobile-tab-log').tap()
  const newest = page.locator('.game-log__entry').first()
  await expect(newest.locator('.game-log__token')).toHaveAttribute('data-player-number', '1')
  // Only the sheet scrolls, never a second box inside it.
  expect(await page.locator('.game-log__entries').evaluate((list) => getComputedStyle(list).overflowY)).toBe('visible')
})
