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

for (const viewport of [{ width: 360, height: 560 }, { width: 360, height: 640 }, { width: 640, height: 360 }, { width: 844, height: 390 }]) {
  for (const language of ['en', 'pl', 'es']) {
    test.describe(`low screen ${viewport.width}x${viewport.height} in ${language}`, () => {
      test.use({ viewport, e2eConfig: { dice: [1, 2], propertyOwners: { 1: 1, 3: 1 }, buildings: { 1: 1, 3: 1 } } })

      test('the notification leaves the space, its rent and the dice in view, and the tabs keep apart', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(language)
        await page.locator('.setup__player-name').first().fill('Aleksandra')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        await page.locator('.setup__start').tap()
        await page.locator('.mobile-action-bar__actions > button').first().tap()
        await expect(page.locator('.game-notification .money-transfer')).toBeVisible({ timeout: 8_000 })
        const result = await page.evaluate(() => {
          const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          const amount = document.querySelector('.game-notification .money-transfer__amount')!
          const labels = Array.from(document.querySelectorAll('.mobile-panel-tabs button > span')).map((label) => {
            const range = document.createRange()
            range.selectNodeContents(label)
            return range.getBoundingClientRect()
          })
          return {
            cardCovered: Math.max(0, Math.round(box('.phone-space-card').bottom - box('.game-notification').top)),
            diceCovered: Math.max(0, Math.round(box('.phone-status__dice').bottom - box('.game-notification').top)),
            amountCut: amount.scrollWidth > amount.clientWidth + 1,
            labelsTouch: labels.slice(1).filter((label, index) => label.left - labels[index].right < 2).length,
          }
        })
        expect(result).toEqual({ cardCovered: 0, diceCovered: 0, amountCut: false, labelsTouch: 0 })
      })
    })
  }
}
