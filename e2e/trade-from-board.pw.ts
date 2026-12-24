import { test, expect } from './fixtures'

// The details of another player's space open the trade form with that player and that space chosen.

const owned = { propertyOwners: { 5: 1, 6: 1, 8: 1, 9: 1, 15: 0, 11: 2, 13: 2, 14: 2 }, buildings: { 11: 1 } } as const

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: owned })

    test('a trade starts from the space on the board', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame({ players: ['Ann', 'Bob', 'Cid'] })
      const space = (index: number) => page.locator('.board .space').nth(index).locator('.space__details-trigger')
      const ask = page.locator('.space-dialog__trade')

      await space(15).click()
      await expect(page.locator('.space-dialog')).toBeVisible()
      await expect(ask, 'own space').toHaveCount(0)
      await page.keyboard.press('Escape')
      await space(12).click()
      await expect(ask, 'nobody owns it').toHaveCount(0)
      await page.keyboard.press('Escape')
      await space(13).click()
      await expect(ask, 'the group has a house').toHaveCount(0)
      await page.keyboard.press('Escape')

      await space(6).click()
      await expect(ask.locator('svg'), 'on a phone the sign is all there is').toBeVisible()
      await ask.click()
      await expect(page.locator('.space-dialog')).toHaveCount(0)
      const form = page.locator('[data-game-sheet="trade-create"]')
      await expect(form).toBeVisible()
      await expect(form.getByRole('radio', { name: /Bob/ })).toBeChecked()
      await expect(form.getByLabel('Oriental Avenue', { exact: true })).toBeChecked()
      await expect(form.getByLabel('Vermont Avenue', { exact: true })).not.toBeChecked()

      // Closed without an offer, the form starts empty the next time.
      await form.locator('.mobile-game-sheet__close').click()
      await expect(form).toHaveCount(0)
      await expect(space(6)).toBeFocused()
      await page.locator('.mobile-action-bar__trade, .panel__navigation-trade, .panel__trade-launch').filter({ visible: true }).first().click()
      await expect(form.getByRole('radio', { name: /Bob/ })).not.toBeChecked()
    })
  })
}
