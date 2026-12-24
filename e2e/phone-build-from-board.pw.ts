import { test, expect } from './fixtures'

// The details of an own street hold its buttons, so nobody has to look for it again in the Properties tab.

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const viewport of [{ width: 360, height: 560 }, { width: 390, height: 740 }, { width: 640, height: 360 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: { 1: 0, 3: 0, 6: 1 }, buildings: { 1: 3, 3: 4 } } })

    test('a house, then a hotel, are built from the board', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      await page.locator('.space').nth(1).locator('.space__details-trigger').tap()
      const details = page.getByRole('dialog', { name: 'Mediterranean Avenue' })
      const buttons = details.locator('.space-dialog__actions button')
      await expect(buttons).toHaveText(['Build house — $50'])
      await expect(buttons.first()).toBeInViewport({ ratio: 1 })
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.space-dialog'))
      expect(audit.violations.map(({ id }) => id)).toEqual([])

      await buttons.first().tap()
      await expect(details.locator('tr.is-current')).toContainText('4 houses')
      await expect(buttons).toHaveText(['Build hotel — $50'])
      // Another action under the finger takes a tap only after a moment (useSteadyTap).
      await page.waitForTimeout(550)
      await buttons.first().tap()
      await expect(details.locator('tr.is-current')).toContainText('Hotel')
      await expect(buttons).toHaveCount(0)
      expect(await details.evaluate((dialog) => dialog.contains(document.activeElement)), 'the focus stays in the dialog').toBe(true)
      await page.keyboard.press('Escape')
      await expect(page.locator('.player-hud__cash').first()).toHaveText('$1,400')

      await page.locator('.space').nth(6).locator('.space__details-trigger').tap()
      await expect(page.getByRole('dialog', { name: 'Oriental Avenue' })).toBeVisible()
      await expect(page.locator('.space-dialog__actions')).toHaveCount(0)
    })
  })
}
