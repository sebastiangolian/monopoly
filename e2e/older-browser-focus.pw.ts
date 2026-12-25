import { test, expect } from './fixtures'

// Safari before 17.4 has no Element.checkVisibility; the game has to go on without it.

test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 3] } })

test('a turn and the help work without checkVisibility', async ({ game, page }) => {
  void game
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => { delete (Element.prototype as Partial<Element>).checkVisibility })
  await page.goto('/')
  await page.locator('.setup__start').focus()
  await page.keyboard.press('Enter')
  const primary = page.locator('.mobile-action-bar__actions > button').first()
  await expect(primary).toBeFocused()
  await primary.tap()
  await page.locator('[data-game-sheet=purchase]').getByRole('button').first().tap()
  await expect(primary).toHaveText('End turn')
  await expect(primary).toBeFocused()
  await page.locator('.header__settings-button').tap()
  await page.getByRole('button', { name: 'How to play' }).tap()
  await expect(page.locator('dialog.how-to-play')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.how-to-play')).toHaveCount(0)
  await expect(page.locator('.app-error')).toHaveCount(0)
  expect(errors).toEqual([])
})
