import { test, expect } from './fixtures'

// A tap on New game must not throw the saved game away, and starting a new one puts it aside.

for (const viewport of [{ width: 360, height: 640 }, { width: 640, height: 360 }, { width: 1280, height: 800 }]) {
  test(`the saved game waits until a new one starts at ${viewport.width}x${viewport.height}`, async ({ game, page }) => {
    await page.setViewportSize(viewport)
    await game.startGame({ players: ['Alice', 'Bob'] })
    await page.reload()
    await page.getByRole('button', { name: 'New game' }).click()
    await expect(page.locator('.setup__saved-note')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    await page.getByRole('button', { name: 'Back to the saved game' }).click()
    await expect(page.getByRole('heading', { name: 'Saved game found' })).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.getByRole('button', { name: 'New game' }).click()
    await expect(page.locator('.setup__saved-note'), 'the form opens at its top').toBeInViewport({ ratio: 1 })
    await page.reload()
    await expect(page.locator('.saved-game')).toContainText('Alice')

    await page.getByRole('button', { name: 'New game' }).click()
    await page.getByLabel('Player 1 name').fill('Cara')
    await page.getByRole('button', { name: 'Start game' }).click()
    await expect(page.locator('.board')).toBeVisible()
    await page.reload()
    await expect(page.locator('.saved-game')).toContainText('Cara')
    await expect(page.locator('.saved-game')).not.toContainText('Alice')
    await expect(page.locator('.other-games li')).toHaveCount(1)
    await expect(page.locator('.other-games')).toContainText('Alice, Bob')
  })
}
