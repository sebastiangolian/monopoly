import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The on-screen keyboard makes the page shorter in some browsers; the amount being typed has to stay in view.

async function typeAboveKeyboard(page: Page, field: Locator, width: number, left: number) {
  await field.tap()
  await page.setViewportSize({ width, height: left })
  await expect.poll(() => field.evaluate((input) => {
    const box = input.getBoundingClientRect()
    return box.top >= 0 && box.bottom <= innerHeight && [box.top + 3, box.bottom - 3].every((y) => document.elementFromPoint(box.left + box.width / 2, y) === input)
  })).toBe(true)
  await field.fill('123')
  await expect(field).toHaveValue('123')
}

for (const { width, height, left } of [{ width: 390, height: 740, left: 400 }, { width: 360, height: 640, left: 330 }, { width: 844, height: 390, left: 190 }, { width: 740, height: 360, left: 170 }]) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 3], propertyOwners: { 1: 0, 3: 0, 6: 1 } } })

    test('the bid of an auction', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').tap()
      await page.locator('.mobile-action-bar__actions > button').first().tap()
      const purchase = page.locator('[data-game-sheet=purchase]')
      await expect(purchase).toBeVisible()
      await purchase.getByRole('button').last().tap()
      await typeAboveKeyboard(page, page.locator('#auction-bid'), width, left)
    })

    test('the cash of a trade', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').tap()
      await page.locator('.mobile-action-bar__trade').tap()
      await typeAboveKeyboard(page, page.locator('.trade-form__cash > input').first(), width, left)
    })
  })
}
