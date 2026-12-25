import { test, expect } from './fixtures'

// Dialogs and notices appear whichever panel tab is selected: a debt raised while the player looks
// at Properties, and a drawn card while they look at Players.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

function rollButton(page: import('@playwright/test').Page, width: number) {
  return width > 900
    ? page.locator('.mobile-action-bar__actions > button').first()
    : page.locator('.mobile-action-bar__actions button').first()
}

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height} debt`, () => {
    // Player 1 has $10 and rolls 2 + 3 onto player 2's railroad: the rent becomes a debt.
    test.use({ viewport, e2eConfig: { dice: [2, 3], propertyOwners: { 5: 1 }, playerCash: [10, 1500] } })

    test('the debt dialog opens on the Properties tab and can be set aside to mortgage', async ({ game, page }) => {
      void game // installs the fixture before the app loads
      // A sheet that still slides in moves its button away from under the click.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await page.locator('#mobile-tab-properties').click()
          await rollButton(page, viewport.width).click()

          const debt = page.locator('[data-game-sheet="debt"]')
          await expect(debt, `${label}: debt dialog on the Properties tab`).toBeVisible({ timeout: 8_000 })
          await expect(debt).toHaveAttribute('role', 'dialog')
          await expect(page.locator('#mobile-tab-properties')).toHaveAttribute('aria-selected', 'true')

          // Properties in the dialog sets it aside so the player can mortgage; the Game tab brings it back.
          await debt.locator('.panel__debt-manage').click()
          await expect(debt, `${label}: set aside`).toBeHidden()
          await expect(page.locator('#mobile-properties-panel')).toBeVisible()
          await page.locator('#mobile-tab-players').click()
          await expect(debt, `${label}: stays aside on another tab`).toBeHidden()
          await page.locator('#mobile-tab-game').click()
          await expect(debt, `${label}: back on the Game tab`).toBeVisible()
        }
      }
    })
  })

  test.describe(`${viewport.width}x${viewport.height} card`, () => {
    // 3 + 4 lands on Chance; the first Chance card is drawn.
    test.use({ viewport, e2eConfig: { dice: [3, 4] } })

    test('a drawn card shows on the Players and Log tabs', async ({ game, page }) => {
      void game
      for (const [index, locale] of locales.entries()) {
        const edition = editions[index]
        const label = `${viewport.width} ${locale}/${edition}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
        await page.locator('#mobile-tab-players').click()
        await rollButton(page, viewport.width).click()
        // On a phone the piece waits on Chance until the card is read, so it may still be "moving".
        await expect(page.locator('.card-draw'), `${label}: card on the Players tab`).toBeVisible({ timeout: 8_000 })
        if (await page.locator('[role="dialog"]').count() === 0) {
          await page.locator('#mobile-tab-log').click()
          await expect(page.locator('.card-draw'), `${label}: card on the Log tab`).toBeVisible()
        }
      }
    })
  })
}
