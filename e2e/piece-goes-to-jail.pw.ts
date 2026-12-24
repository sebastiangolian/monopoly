import { test, expect } from './fixtures'

// The piece goes to Jail at once, not only when the next turn begins.

for (const viewport of [{ width: 390, height: 740 }, { width: 1280, height: 800 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })
    const jailed = (page: import('@playwright/test').Page) => page.locator('.board .space').nth(10).locator('.token[data-player-number="1"]')
    const roll = (page: import('@playwright/test').Page, name = 'Roll dice') => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()

    test.describe('from Go To Jail', () => {
      test.use({ e2eConfig: { playerPositions: [27, 0], dice: [1, 2] } })
      test('leaps there before the turn can end', async ({ game, page }) => {
        await game.startGame()
        await roll(page).click()
        await expect(page.locator('.board .space').nth(30).locator('.token[data-player-number="1"]'), 'first the space itself').toHaveCount(1, { timeout: 8_000 })
        await expect(roll(page, 'End turn')).toBeVisible({ timeout: 5_000 })
        await expect(jailed(page)).toHaveCount(1)
      })
    })

    test.describe('after three doubles', () => {
      test.use({ e2eConfig: { playerPositions: [0, 0], dice: [1, 1, 5, 5, 2, 2] } })
      test('leaps there from where it stands', async ({ game, page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await game.startGame()
        await roll(page).click()
        await roll(page, 'Roll again').click({ timeout: 8_000 })
        await page.locator('[data-game-sheet="purchase"]').waitFor({ timeout: 1_500 }).then(() => page.locator('[data-game-sheet="purchase"] button').first().click(), () => undefined)
        await roll(page, 'Roll again').click({ timeout: 8_000 })
        await expect(roll(page, 'End turn')).toBeVisible({ timeout: 8_000 })
        await expect(jailed(page)).toHaveCount(1)
      })
    })
  })
}
