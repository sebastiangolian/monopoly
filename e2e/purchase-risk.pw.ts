import { test, expect } from './fixtures'
import { reachTexts } from '../src/i18n/reach'

// A purchase that leaves too little for the rents just ahead says so before the money is gone.
for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [360, 640, 16, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [390, 740, 24, 'pl', 'light'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('a purchase warns about the next roll only when the cash left may not be enough', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.evaluate(() => localStorage.setItem('start', localStorage.getItem('monopoly.game.save')!))
      const buyWith = async (cash: number) => {
        await page.evaluate((money) => {
          const save = JSON.parse(localStorage.getItem('start')!) as { game: { players: Array<Record<string, unknown>> } & Record<string, unknown> }
          // On Reading Railroad, one of the light blue hotels 4 steps ahead.
          Object.assign(save.game, { current: 0, phase: 'decision', dice: [2, 3], owners: { 6: 1, 8: 1, 9: 1 }, buildings: { 6: 4, 8: 4, 9: 'hotel' } })
          Object.assign(save.game.players[0], { position: 5, cash: money })
          localStorage.setItem('prepared', JSON.stringify(save))
        }, cash)
        await page.goto('icon.svg')
        await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
        await page.goto('/')
        await page.locator('.setup--saved .setup__start').click()
      }
      const sheet = page.locator('[data-game-sheet="purchase"]')
      const risk = sheet.locator('.panel__purchase-risk')

      await buyWith(700)
      // 3 steps to 400 (2 throws) and 4 steps to the hotel (3 throws) of 36.
      await expect(risk).toHaveText(new RegExp(reachTexts[locale].risk.replace(/[.()]/g, '\\$&').replace('{percent}', '8').replace('{amount}', '.*600.*')))
      await expect(sheet).toHaveAttribute('aria-describedby', /purchase-risk/)
      const buttons = sheet.locator('.panel__debt-actions > button')
      // With enlarged text the sheet scrolls, but the first button is in view.
      for (const button of textSize > 16 ? [buttons.first()] : await buttons.all()) await expect(button).toBeInViewport({ ratio: 0.99 })
      expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.screenshot({ path: `test-results/risk-${width}-${textSize}.png` })

      await buyWith(800)
      await expect(sheet.locator('.panel__purchase-cash')).toContainText('600')
      await expect(risk).toHaveCount(0)
    })
  })
}
