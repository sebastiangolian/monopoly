import { test, expect } from './fixtures'

const words = {
  en: { houses: 'Houses: +3 — $150', hotels: 'Hotels: +3 — $150', group: 'Light blue' },
  pl: { houses: 'Domy: +3 — $150', hotels: 'Hotele: +3 — $150', group: 'Błękitne' },
  es: { houses: 'Casas: +3 — $150', hotels: 'Hoteles: +3 — $150', group: 'Azul claro' },
} as const

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      const phone = viewport.width < 1000
      // The whole light blue group, and orange without one street.
      test.use({ viewport, hasTouch: true, isMobile: phone, e2eConfig: { dice: [1, 3], playerCash: [2000, 1500], propertyOwners: { 6: 0, 8: 0, 9: 0, 16: 0, 18: 0 } } })

      test('five taps take a whole colour to its hotels', async ({ game, page }) => {
        void game
        const t = words[locale]
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__start').click()
        await (phone ? page.locator('#mobile-tab-properties') : page.locator('[role="tab"][aria-controls="mobile-properties-panel"]').first()).click()
        const build = page.locator('.panel__build-group')
        await expect(build, 'only the whole colour has the button').toHaveCount(1)
        await expect(build).toContainText(t.houses)
        await expect(build).toHaveAccessibleName(`${t.group}: ${t.houses}`)
        const box = (await build.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
        await page.screenshot({ path: `test-results/build-whole-colour-${viewport.width}-${locale}.png` })
        await build.click()
        const news = page.locator('.game-notification')
        await expect(news, 'one price for all three').toContainText('$150')
        await expect(news).not.toContainText('$50')
        await expect(news).toContainText('Connecticut')
        await expect(news).toContainText('Oriental')
        for (let house = 1; house < 4; house++) {
          await expect(build).toContainText(t.houses)
          await build.click()
        }
        await expect(build).toContainText(t.hotels)
        expect((await build.boundingBox())!.y, 'the button stays under the finger').toBeCloseTo(box.y, 0)
        await build.click()
        await expect(build).toHaveCount(0)
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game)
        expect(saved.buildings).toEqual({ 6: 'hotel', 8: 'hotel', 9: 'hotel' })
        expect(saved.players[0].cash).toBe(2000 - 5 * 150)
      })
    })
  }
}

test.describe('with the text at 150%', () => {
  for (const width of [280, 360]) {
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 653 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], playerCash: [2000, 1500], propertyOwners: { 6: 0, 8: 0, 9: 0 } } })

      test('the colour and its button stand side by side', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.addInitScript(() => localStorage.setItem('monopoly-language', 'es'))
        await page.goto('/')
        await page.locator('.setup__start').click()
        await page.locator('#mobile-tab-properties').click()
        const fits = await page.locator('.panel__property-group-header').first().evaluate((header) => ({
          wide: header.scrollWidth > header.clientWidth + 1 || header.getBoundingClientRect().right > innerWidth,
          cut: [...header.children].some((child) => child.scrollWidth > child.clientWidth + 1),
        }))
        expect(fits).toEqual({ wide: false, cut: false })
        await page.screenshot({ path: `test-results/build-whole-colour-large-${width}.png` })
      })
    })
  }
})
