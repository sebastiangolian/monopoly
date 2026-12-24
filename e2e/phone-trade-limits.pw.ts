import { test, expect } from './fixtures'

// The trade form lets a person choose only what the rules allow, so no offer disappears without a word.

test.use({
  viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true,
  e2eConfig: { playerCash: [1500, 1500, 200], propertyOwners: { 1: 0, 3: 0, 5: 0, 6: 2 }, buildings: { 1: 1 } },
})

test('cash and streets that cannot be traded stay out of the offer', async ({ game, page }) => {
  void game // installs the deterministic state before the app loads
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.setup__add-player').tap()
  await page.locator('.setup__start').tap()
  await page.locator('.mobile-action-bar__trade').tap()
  const form = page.locator('[data-game-sheet="trade-create"]')
  const [give, receive] = [form.locator('.trade-form__sides fieldset').nth(0), form.locator('.trade-form__sides fieldset').nth(1)]
  await expect(give.getByRole('checkbox', { name: /Baltic Avenue/ })).toBeDisabled()
  await expect(give.getByRole('checkbox', { name: /Mediterranean Avenue/ })).toBeDisabled()
  await expect(give.getByRole('checkbox', { name: /Reading Railroad/ })).toBeEnabled()

  // Asking the rich player for 500 and then turning to the poor one.
  await form.locator('.trade-form__partner').nth(0).tap()
  const more = receive.locator('.trade-form__step').nth(1)
  for (let tap = 0; tap < 10; tap++) await more.tap()
  await expect(page.locator('#trade-request-cash')).toHaveValue('500')
  await form.locator('.trade-form__partner').nth(1).tap()
  await expect(page.locator('#trade-request-cash')).toHaveValue('200')

  // At the limit the button does nothing, but the keyboard keeps its place.
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#trade-request-cash')).toHaveValue('200')
  await expect(more).toBeFocused()
  await expect(more).toHaveAttribute('aria-disabled', 'true')

  // An amount typed above the limit keeps the form open.
  await page.locator('#trade-request-cash').fill('900')
  await form.locator('button[type="submit"]').tap()
  await expect(form).toBeVisible()
  await page.locator('#trade-request-cash').fill('100')
  await form.locator('button[type="submit"]').tap()
  await expect(page.locator('[data-game-sheet="trade-confirmation"]')).toBeVisible()
})
