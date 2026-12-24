import { test, expect } from './fixtures'

// The longest name a player can have must not push the space card or the dice off the table.

for (const viewport of [{ width: 640, height: 360 }, { width: 568, height: 320 }, { width: 844, height: 390 }, { width: 360, height: 560 }, { width: 841, height: 673 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })
    test('the space card keeps its width under a long name', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame({ players: ['Wilhelmina Maksymili', 'Bob'] })
      const measure = () => page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const centre = box('.board__center'), card = box('.phone-space-card'), dice = box('.phone-status__dice')
        const inside = (rect: DOMRect) => rect.left >= centre.left - 1 && rect.right <= centre.right + 1
        return { cardShare: card.width / centre.width, cut: document.querySelector('.phone-space-card')!.scrollWidth - Math.ceil(card.width), inside: inside(card) && inside(dice) && inside(box('.phone-status__head')) }
      })
      for (const step of ['roll', 'purchase']) {
        const layout = await measure()
        expect(layout.cardShare, `${step} ${JSON.stringify(layout)}`).toBeGreaterThan(0.35)
        expect(layout.cut, `${step} ${JSON.stringify(layout)}`).toBeLessThanOrEqual(0)
        expect(layout.inside, `${step} ${JSON.stringify(layout)}`).toBe(true)
        if (step === 'roll') {
          await page.locator('.mobile-action-bar__actions > button').first().tap()
          await expect(page.locator('[data-game-sheet="purchase"]')).toBeVisible({ timeout: 8_000 })
        }
      }
    })
  })
}
