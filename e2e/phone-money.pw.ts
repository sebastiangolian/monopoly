import { test, expect } from './fixtures'

// Payments are visible on a phone: the notification shows who pays whom, and the players' cards what changed.

test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

test.describe('rent', () => {
  test.use({ e2eConfig: { dice: [1, 2], propertyOwners: { 1: 1, 3: 1 }, buildings: { 1: 1, 3: 1 } } })

  test('shows both players, the amount and the change on their cards', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    const toast = page.locator('.game-notification')
    await expect(toast.locator('.money-transfer__amount')).toHaveText('$20', { timeout: 8_000 })
    await expect(toast.locator('.money-transfer__party')).toHaveCount(2)
    await expect(toast.locator('.money-transfer__party--bank')).toHaveCount(0)

    const cards = page.locator('.player-hud__card')
    await expect(cards.nth(0).locator('.player-hud__change')).toHaveText('−$20')
    await expect(cards.nth(1).locator('.player-hud__change')).toHaveText('+$20')
    const inside = await page.locator('.player-hud__change').evaluateAll((chips) => chips.every((chip) => {
      const box = chip.getBoundingClientRect()
      return box.left >= 0 && box.right <= window.innerWidth
    }))
    expect(inside).toBe(true)
    await expect(page.locator('.player-hud__change')).toHaveCount(0, { timeout: 5_000 })
  })
})

test.describe('tax', () => {
  test.use({ e2eConfig: { dice: [1, 3] } })

  test('goes to the bank', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await expect(page.locator('.money-transfer__party--bank')).toBeVisible({ timeout: 8_000 })
    await expect(page.locator('.player-hud__change')).toHaveText('−$200')
  })
})
