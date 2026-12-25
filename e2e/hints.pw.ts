import { test, expect } from './fixtures'
import { adviceTexts } from '../src/i18n/advice'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = adviceTexts[locale]
    // Oriental Avenue (6) completes the light blue set for the first player.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [2, 4], propertyOwners: { 8: 0, 9: 0 } } })

    test('hints say what to do and why, when asked for in Settings', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.locator('.mobile-action-bar__actions > button').first().click()
      const sheet = page.locator('[data-game-sheet="purchase"]')
      await expect(sheet).toBeVisible()
      await expect(page.locator('.advice')).toHaveCount(0)
      await page.reload()

      // The switch is remembered on the device.
      await page.locator('.saved-game, .setup--saved').first().waitFor()
      await page.evaluate(() => localStorage.setItem('monopoly-hints', 'true'))
      await page.reload()
      await page.locator('.setup--saved .setup__start').click()
      await expect(sheet.locator('.advice')).toContainText(t.completes)
      await expect(sheet.locator('.advice')).toBeInViewport({ ratio: 1 })
      await expect(sheet.locator('button').first()).toBeInViewport({ ratio: 1 })
      expect(await sheet.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="purchase"]'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/hint-buy-${width}.png` })

      // With the whole colour in hand there is something to build.
      await sheet.locator('button').first().click()
      const table = page.locator('.phone-status__event .advice')
      await expect(table).toContainText(t.house.split(':')[0])
      await expect(page.locator('.game-notification')).toHaveCount(0, { timeout: 10_000 })
      await page.screenshot({ path: `test-results/hint-build-${width}.png` })
      expect(await table.evaluate((element) => {
        const text = element.getBoundingClientRect(), centre = document.querySelector('.board__center')!.getBoundingClientRect()
        const line = element.parentElement!
        return [text.left >= centre.left, text.right <= centre.right, text.bottom <= centre.bottom + 1, line.scrollHeight <= line.clientHeight + 1]
      }), 'left, right and bottom of the table, nothing cut').toEqual([true, true, true, true])

      await page.locator('.header__settings-button').click()
      const box = page.getByRole('checkbox', { name: t.setting })
      await expect(box).toBeChecked()
      await box.uncheck()
      await page.keyboard.press('Escape')
      await expect(page.locator('.advice')).toHaveCount(0)
      expect(await page.evaluate(() => localStorage.getItem('monopoly-hints'))).toBe('false')
    })

    test('hints in an auction', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => { localStorage.setItem('monopoly-language', value); localStorage.setItem('monopoly-hints', 'true') }, locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.locator('.mobile-action-bar__actions > button').first().click()
      await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click()
      const sheet = page.locator('[data-game-sheet="auction"]')
      await expect(sheet.locator('.advice')).toContainText(t.bid.split('{amount}')[0].trim())
      await expect(sheet.locator('.advice')).toBeInViewport({ ratio: 1 })
      await expect(sheet.locator('.panel__auction-raises button').first()).toBeInViewport({ ratio: 1 })
      expect(await sheet.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `test-results/hint-bid-${width}.png` })
    })
  })
}
