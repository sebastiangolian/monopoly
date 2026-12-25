import { test, expect } from './fixtures'
import { ownBoardTexts } from '../src/i18n/ownBoard'

// Also run in WebKit (playwright.safari.config.ts), where these went wrong.
test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: { 5: 1 } } })

test('every list to choose from is large enough for a finger', async ({ game, page }) => {
  void game
  await page.goto('/')
  await page.locator('input[name="player-controller-1"][value="computer"]').evaluate((input: HTMLInputElement) => input.click())
  const heights = () => page.locator('select:visible').evaluateAll((lists) => lists.map((list) => list.getBoundingClientRect().height))
  // The one in the header is lower on purpose: the start screen has to fit without scrolling.
  expect(await heights()).toHaveLength(2)
  expect(Math.min(...await heights())).toBeGreaterThanOrEqual(32)
  expect((await page.locator('.setup__difficulty select').boundingBox())!.height).toBeGreaterThanOrEqual(40)
  await page.screenshot({ path: 'test-results/lists-setup.png' })
  await page.locator('.setup__start').click()
  await page.locator('.header__settings-button').click()
  expect((await heights()).length).toBeGreaterThan(0)
  for (const height of await heights()) expect(height).toBeGreaterThanOrEqual(40)
  await page.screenshot({ path: 'test-results/lists-settings.png' })
})

test('the answer of a computer never lies on the button that sends the offer', async ({ game, page }) => {
  void game
  await page.goto('/')
  await page.locator('input[name="player-controller-1"][value="computer"]').evaluate((input: HTMLInputElement) => input.click())
  await page.locator('.setup__start').click()
  await page.locator('.mobile-action-bar__trade').click()
  const form = page.locator('.trade-form')
  await form.locator('.trade-form__chip').filter({ hasText: 'Reading' }).click()
  await expect(form.locator('.trade-form__answer')).not.toBeEmpty()
  const send = form.locator('button[type="submit"]')
  expect(await send.evaluate((button) => {
    const box = button.getBoundingClientRect()
    return document.elementFromPoint(box.left + box.width / 2, box.top + 4) === button
  })).toBe(true)
  await form.locator('.trade-form__agree').click()
  await send.click()
  await expect(form).toHaveCount(0)
})

test('the focus returns to the button that opened the names of an own board', async ({ page }) => {
  const t = ownBoardTexts.en
  await page.goto('/')
  await page.locator('input[name="board-edition"][value="own"]').evaluate((input: HTMLInputElement) => input.click())
  const form = page.locator('.own-board')
  await form.locator('.own-board__group input').first().fill('First Street')
  await form.getByRole('button', { name: t.save }).click()
  const edit = page.getByRole('button', { name: t.edit })
  await edit.click()
  await form.getByRole('button', { name: t.save }).click()
  await expect(edit).toBeFocused()
})
