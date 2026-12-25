import { test, expect } from './fixtures'
import { getUi, interpolate } from '../src/i18n/ui'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const ui = getUi(locale)
    // The computer has Tennessee Avenue; New York Avenue and St. James Place belong to the person.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { propertyOwners: { 16: 0, 19: 0, 18: 1, 1: 1 } } })

    test('a computer says how much it wants', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__segmented').nth(1).locator('label').last().click()
      await page.locator('.setup__player-name').nth(1).fill('Konstanty Aleksander')
      await page.locator('.setup__start').click()
      await page.locator('.mobile-action-bar__trade').click()
      const form = page.locator('[data-game-sheet="trade-create"]')
      const [give, receive] = [form.locator('fieldset').nth(0), form.locator('fieldset').nth(1)]
      const agree = form.locator('.trade-form__agree')
      const answer = form.locator('.trade-form__answer')
      await expect(agree).toHaveCount(0)

      await receive.locator('.trade-form__chip').filter({ hasText: /Tennes/ }).click()
      await expect(answer).toHaveText(interpolate(ui.panel.computerFearsMonopoly, { player: 'Konstanty Aleksander' }))
      await expect(agree).toBeInViewport({ ratio: 1 })
      expect(await form.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      // Something of the form is still seen above the answer and the buttons.
      const footer = await form.locator('.trade-form__footer').boundingBox()
      expect(footer!.height).toBeLessThan(height * 0.45)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="trade-create"]'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/trade-price-${width}.png` })

      await agree.click()
      await expect(agree).toHaveCount(0)
      await expect(answer).toHaveText(interpolate(ui.panel.computerLikesTrade, { player: 'Konstanty Aleksander' }))
      await expect(form.locator('button[type="submit"]')).toBeFocused()
      const price = Number(await give.locator('input[type="number"]').inputValue())
      expect(price).toBeGreaterThan(180)
      expect(price % 10).toBe(0)

      // Too much asked for as well: the sum asked for goes down first.
      await receive.locator('.trade-form__chip').filter({ hasText: /Tennes/ }).click()
      await give.locator('input[type="number"]').fill('0')
      await give.locator('.trade-form__chip').filter({ hasText: /York/ }).click()
      await receive.locator('input[type="number"]').fill('1500')
      await expect(agree).toContainText(ui.panel.askLess.split('{amount}')[0].trim())
      await agree.click()
      expect(Number(await receive.locator('input[type="number"]').inputValue())).toBeLessThan(1500)
      await expect(give.locator('input[type="number"]')).toHaveValue('0')

      // The computer keeps its word.
      await form.locator('button[type="submit"]').click()
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.owners[19]), { timeout: 15_000 }).toBe(1)
    })
  })
}
