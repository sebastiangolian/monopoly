import { test, expect } from './fixtures'

// Cash in a trade is set by tapping − and +, within what each player has.

test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, e2eConfig: { playerCash: [120, 1500] } })

test('fifty at a time, never below zero or above the cash at hand', async ({ game, page }) => {
  await game.startGame()
  await page.locator('.mobile-action-bar__trade').tap()
  const form = page.locator('[data-game-sheet="trade-create"]')
  const [give, receive] = [form.locator('fieldset').nth(0), form.locator('fieldset').nth(1)]
  const [less, more] = [give.locator('.trade-form__step').first(), give.locator('.trade-form__step').last()]
  await expect(less).toBeDisabled()
  for (const amount of ['50', '100', '120']) {
    await more.tap()
    await expect(give.locator('input[type="number"]')).toHaveValue(amount)
  }
  await expect(more, 'no more than the player has').toBeDisabled()
  await less.tap()
  await expect(give.locator('input[type="number"]')).toHaveValue('70')
  await receive.getByRole('button', { name: /\+\$50/ }).tap()
  await expect(receive.locator('input[type="number"]')).toHaveValue('50')
  expect(await page.evaluate(() => document.activeElement?.tagName), 'the keyboard stays closed').not.toBe('INPUT')
  await form.locator('button[type="submit"]').tap()
  await expect(page.locator('[data-game-sheet="trade-confirmation"]')).toBeVisible()
})
