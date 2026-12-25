import { test, expect } from './fixtures'

for (const [width, height, locale, scheme] of [[390, 740, 'pl', 'light'], [320, 568, 'es', 'dark'], [844, 390, 'pl', 'light'], [1280, 800, 'en', 'light']] as const) {
  for (const [what, buildings, text] of [['houses', { 6: 2, 8: 2, 9: 3 }, /175/], ['no houses', {}, /(Brak budynków|Sin edificios|No buildings): \$0/]] as const) {
    test.describe(`${width}x${height} ${locale}, ${what}`, () => {
      // Chance: general repairs, $25 for a house and $100 for a hotel.
      test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [3, 4], propertyOwners: { 6: 0, 8: 0, 9: 0 }, buildings, cardOrder: { chance: [15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] } } })
      test('a repair card says what it costs in all', async ({ game, page }) => {
        void game
        await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__start').click()
        await page.locator('.mobile-action-bar__actions > button').first().click()
        const total = page.locator('.card-draw__total')
        await expect(total).toHaveText(text)
        await expect(page.locator('.card-draw .panel__notice-close')).toBeInViewport({ ratio: 1 })
        const card = (await page.locator('.card-draw').boundingBox())!
        const line = (await total.boundingBox())!
        expect(line.x >= card.x && line.x + line.width <= card.x + card.width).toBe(true)
        await page.screenshot({ path: `test-results/card-total-${width}-${what === 'houses' ? 1 : 0}.png` })
      })
    })
  }
}
