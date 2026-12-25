import { test, expect } from '@playwright/test'

// The new game screen is prefilled with the setup of the last game started on the device.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })

    test('players, difficulty and edition are kept for the next game', async ({ page }) => {
      for (const [index, locale] of locales.entries()) {
        const edition = editions[index]
        const label = `${viewport.width} ${locale}/${edition}`
        await page.goto('/monopoly/')
        await page.evaluate(() => localStorage.clear())
        await page.reload()
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.locator('.setup__add-player').click()
        await page.locator('.setup__player-name').nth(0).fill('Ann')
        await page.locator('.setup__player-name').nth(2).fill('Zoe')
        await page.locator('input[name="player-controller-1"][value="computer"]').check()
        await page.locator('.setup__difficulty select').selectOption('hard')
        const computerName = await page.locator('.setup__player-name').nth(1).inputValue()
        await page.locator('.setup__start').click()
        await expect(page.locator('.mobile-panel-tabs'), `${label}: game started`).toBeVisible()

        // Reload, then decline the saved game to reach the new game screen.
        await page.reload()
        await page.locator('section.setup button').nth(1).click()

        const names = page.locator('.setup__player-name')
        await expect(names, `${label}: player count`).toHaveCount(3)
        expect(await names.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value)), `${label}: names`)
          .toEqual(['Ann', computerName, 'Zoe'])
        await expect(page.locator('input[name="player-controller-1"][value="computer"]'), `${label}: controller`).toBeChecked()
        await expect(page.locator('.setup__difficulty select'), `${label}: difficulty`).toHaveValue('hard')
        await expect(page.locator(`input[name="board-edition"][value="${edition}"]`), `${label}: edition`).toBeChecked()
      }
    })
  })
}

test('a computer that gave its name to a person gets it back in the next game', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 })
  await page.goto('/')
  const names = page.locator('.setup__player-name')
  await page.locator('input[name="player-controller-1"][value="computer"]').check()
  await names.first().fill('Leo')
  await page.locator('.setup__start').click()
  await expect(page.locator('.player-hud__card')).toContainText(['Leo', 'Ada'])

  await page.locator('.header__settings-button').click()
  await page.locator('.header__restart').click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete this game' }).click()
  await names.first().fill('Ada')
  await page.locator('.setup__start').click()
  await expect(page.locator('.player-hud__card')).toContainText(['Ada', 'Leo'])
})
