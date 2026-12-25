import { test, expect } from './fixtures'

const words = {
  en: 'Aleksandra owns the whole colour: Brown.',
  pl: 'Aleksandra ma cały kolor: Brązowe.',
  es: 'Aleksandra tiene todo el color: Marrón.',
} as const

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // Aleksandra owns Mediterranean Avenue and lands on Baltic Avenue.
      test.use({ viewport, hasTouch: true, isMobile: viewport.width < 1000, e2eConfig: { dice: [1, 2], propertyOwners: { 1: 0 } } })

      test('buying the last street of a colour is announced', async ({ game, page }) => {
        void game
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        await page.locator('.setup__start').click()
        const next = page.locator('.mobile-action-bar__actions > button').first()
        await next.click()
        await page.getByRole('button', { name: { en: /^Buy/, pl: /^Kup/, es: /^Comprar/ }[locale] }).first().click()
        const notice = page.locator('.game-notification')
        await expect(notice).toContainText(words[locale])
        const fits = await notice.evaluate((element) => {
          const box = element.getBoundingClientRect()
          return element.scrollWidth <= element.clientWidth + 1 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && box.top >= 0
        })
        expect(fits).toBe(true)
        await page.screenshot({ path: `test-results/whole-colour-${viewport.width}-${locale}.png` })
      })
    })
  }
}

test.describe('a computer completes a colour', () => {
  // Leo has Mediterranean Avenue, lands on Baltic Avenue and builds at once.
  test.use({ viewport: { width: 1280, height: 800 }, e2eConfig: { dice: [1, 3, 1, 2], playerCash: [1500, 1500], propertyOwners: { 1: 1 } } })

  test('the table keeps the news while the computer goes on', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await page.locator('.setup__player-name').nth(1).fill('Leo')
    await page.locator('.setup__start').click()
    await page.getByRole('button', { name: 'Roll dice' }).click()
    await page.getByRole('button', { name: 'End turn' }).click()
    await expect(page.locator('.game-log__entries')).toContainText(/Leo.*built a house/, { timeout: 15_000 })
    await expect(page.locator('.phone-status__recap')).toContainText('Brown: whole colour', { timeout: 15_000 })
  })
})
