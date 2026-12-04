import { expect, test } from './fixtures'
import { selectors } from './selectors'

test.describe('Stage 42 landing decisions and notifications', () => {
  test('defers purchase dialog until the token reaches the unowned property and shows one Buy/Pass set', async ({ game, page }) => {
    await game.startGame()
    await game.roll()

    const token = page.locator('.token--moving')
    const purchase = page.getByRole('dialog', { name: 'Buy property' })
    await expect(token).toHaveCount(1)
    await expect(purchase).toBeHidden()
    await expect(page.locator('.board-center-actions').getByRole('button', { name: /Buy property|Pass/ })).toHaveCount(0)

    await expect(token).toHaveCount(0, { timeout: 5_000 })
    await expect(purchase).toBeVisible()
    await expect(purchase.getByRole('button', { name: 'Buy property' })).toHaveCount(1)
    await expect(purchase.getByRole('button', { name: 'Pass' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Buy property' })).toHaveCount(1)
  })

  test('shows a card notification only after both the initial and card movement have settled', async ({ game, page }) => {
    await game.startGame()
    await page.evaluate(() => {
      // The e2e fixture is supplied before application startup; this assertion
      // documents the deterministic Go-back-three card setup used by the test.
      expect(window.__MONOPOLY_E2E__?.cardOrder?.chance?.[0]).toBe(8)
    })
    await game.roll()

    const token = page.locator('.token--moving')
    const notification = page.locator('.game-notification')
    await expect(token).toHaveCount(1)
    await expect(notification).toBeHidden()
    await expect(token).toHaveCount(0, { timeout: 8_000 })
    await expect(notification).toBeVisible()
    await expect(notification).toContainText('Go back 3 spaces')
    await expect(page.locator('.space--active-player')).toHaveAttribute('aria-label', /Mediterranean Avenue/)
  })

  test('reduced motion presents the landing decision immediately without animating the token', async ({ game, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await game.startGame()
    await game.roll()

    await expect(page.locator('.token--moving')).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Buy property' })).toBeVisible()
  })
})
