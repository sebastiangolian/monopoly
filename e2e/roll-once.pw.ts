import { test, expect } from './fixtures'

// Doubles give another roll, but only after the piece has arrived.

for (const viewport of [{ width: 390, height: 740 }, { width: 1280, height: 800 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: { dice: [5, 5, 1, 2] } })

    test('two quick taps on Roll dice roll once', async ({ game, page }) => {
      await game.startGame()
      const roll = page.getByRole('button', { name: 'Roll dice', exact: true }).filter({ visible: true }).first()
      await roll.click()
      await expect(page.locator('.token--moving')).toHaveCount(1)
      if (viewport.width < 600) await expect(roll).toHaveAttribute('aria-disabled', 'true')
      await roll.click({ force: true, timeout: 2_000 })
      await expect(page.getByRole('button', { name: 'Roll again' }).filter({ visible: true }).first()).toBeVisible({ timeout: 8_000 })
      await expect(page.locator('.board .space').nth(10).locator('.token[data-player-number="1"]')).toHaveCount(1)
    })
  })
}
