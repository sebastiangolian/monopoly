import { test, expect } from './fixtures'

// A bankruptcy summary and a drawn card can wait for the player at the same time. Closing one must
// not bring the other one back.

test.use({
  viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true,
  // The first player cannot pay Income Tax; the second one draws a Chance card.
  e2eConfig: { dice: [1, 3, 3, 4], playerCash: [10, 1500, 1500], cardOrder: { chance: [0, 1, 2] } },
})

test('both notices close for good', async ({ game, page }) => {
  void game // installs the deterministic state before the app loads
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.setup__add-player').tap()
  await page.locator('.setup__start').tap()
  const action = page.locator('.mobile-action-bar__actions > button').first()
  await action.tap()
  await page.locator('[data-game-sheet="debt"]').getByRole('button', { name: /bankruptcy/i }).tap()
  const confirm = page.getByRole('alertdialog').getByRole('button').first()
  if (await confirm.isVisible()) await confirm.tap()
  const summary = page.locator('.panel__bankruptcy')
  await expect(summary).toBeVisible()
  await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLButtonElement) => button.click())
  const card = page.locator('.card-draw')
  await expect(card).toBeVisible()

  await card.locator('.panel__notice-close').tap()
  await expect(card).toHaveCount(0)
  await summary.locator('.panel__notice-close').tap()
  await expect(summary).toHaveCount(0)
  await expect(card, 'the card stays closed').toHaveCount(0)
})
