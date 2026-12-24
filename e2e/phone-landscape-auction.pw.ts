import { test, expect } from './fixtures'

// On its side a phone is low: everything a bidder can do must be in view without scrolling.

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // The second player can afford no quick raise, only a typed amount or the way out.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], playerCash: [12_000, 105, 9_500, 11_000] } })
      test('raises, the offer and the way out are in view', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
        await page.locator('input[name="board-edition"][value="poland"]').check()
        for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
        await page.locator('.setup__start').tap()
        await page.locator('.mobile-action-bar__actions > button').first().tap()
        await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').tap()
        const auction = page.locator('[data-game-sheet="auction"]')
        const buttons = auction.locator('.panel__auction-form button')
        await expect(buttons).toHaveCount(5)
        for (let index = 0; index < 5; index++) await expect(buttons.nth(index), `button ${index + 1}`).toBeInViewport({ ratio: 1 })
        const small = await buttons.evaluateAll((items) => items.filter((item) => item.getBoundingClientRect().height < 44 || item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent))
        expect(small, 'too small or cut').toEqual([])

        await buttons.nth(2).tap()
        await expect(auction.locator('.panel__auction-raises button:not([disabled])')).toHaveCount(0)
        await expect(auction.locator('.panel__auction-drop')).toBeInViewport({ ratio: 1 })
        await auction.locator('.panel__auction-drop').tap()
        await expect(auction.locator('li[data-status="dropped"]')).toHaveCount(1)
      })
    })
  }
}
