import { test, expect } from './fixtures'
import { headStartTexts } from '../src/i18n/headStart'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = headStartTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('one player starts with more cash, also in the next game', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__player-name').first().fill('Aleksandra Konstancj')
      await page.locator('.setup__player-name').nth(1).fill('Zosia')
      await page.locator('.setup__house-rules summary').click()
      const group = page.locator('.setup__head-start')
      await expect(group.locator('label')).toHaveText(['Aleksandra Konstancj', 'Zosia'])
      await group.locator('label').last().click()
      const title = t.title.replace('{amount}', '$500')
      await expect(page.locator('.setup__house-rules-chosen')).toHaveText(title)
      await group.scrollIntoViewIfNeeded()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      for (const box of await group.locator('label').all()) expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(43)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.setup__house-rules'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/head-start-${width}.png` })
      await page.locator('.setup__start').click()
      await expect(page.locator('.player-hud__cash')).toHaveText(['$1,500', '$2,000'])
      await page.locator('#mobile-tab-log').click()
      await expect(page.locator('.game-log')).toContainText(t.log.replace('{amount}', '$500').replace('{players}', 'Zosia'))

      // The choice is remembered with the names, and the old game waits.
      await page.reload()
      await page.locator('.setup--saved > button').nth(1).click()
      await expect(page.locator('.setup__house-rules-chosen')).toHaveText(title)
    })
  })
}
