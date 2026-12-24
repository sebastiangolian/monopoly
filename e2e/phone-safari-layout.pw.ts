import { test, expect } from './fixtures'

// Things Safari on an iPhone does differently and that can be checked in any browser.

test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], propertyOwners: { 1: 0, 6: 1 } } })

test('no field is small enough to make Safari zoom the page', async ({ game, page }) => {
  void game // installs the deterministic state before the app loads
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const small = () => page.evaluate(() => Array.from(document.querySelectorAll('input:not([type="radio"], [type="checkbox"]), select'))
    .filter((field) => field.getClientRects().length > 0 && parseFloat(getComputedStyle(field).fontSize) < 16)
    .map((field) => field.id || field.className || field.parentElement!.className))
  await page.goto('/')
  await page.locator('input[name="player-controller-1"][value="computer"]').check()
  expect(await small(), 'new game').toEqual([])
  await page.locator('input[name="player-controller-1"][value="human"]').check()
  await page.locator('.setup__start').tap()

  await page.locator('.mobile-action-bar__trade').tap()
  await expect(page.locator('#trade-offer-cash')).toBeVisible()
  expect(await small(), 'trade').toEqual([])
  await page.keyboard.press('Escape')

  await page.locator('.mobile-action-bar__actions > button').first().tap()
  await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').tap({ timeout: 8_000 })
  await expect(page.locator('#auction-bid')).toBeVisible()
  expect(await small(), 'auction').toEqual([])
})

test('the pieces of the new game screen do not depend on how a browser places a legend', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('group', { name: 'Player 1', exact: true })).toBeVisible()
  expect(await page.locator('.setup__player legend').count()).toBe(0)
  const outside = await page.locator('.setup__player').evaluateAll((rows) => rows.filter((row) => {
    const [box, piece] = [row.getBoundingClientRect(), row.querySelector('.setup__player-token')!.getBoundingClientRect()]
    return piece.top < box.top || piece.bottom > box.bottom
  }).length)
  expect(outside).toBe(0)
})
