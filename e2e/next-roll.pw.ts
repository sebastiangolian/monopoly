import { test, expect } from './fixtures'
import { reachTexts } from '../src/i18n/reach'

// The details of a space say who can come there with the next roll, for example before building.
for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [360, 640, 16, 'es', 'dark'], [280, 653, 16, 'es', 'light'], [390, 740, 24, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('shows who can land on a space and how likely it is', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      for (let seat = 2; seat < 6; seat++) await page.locator('.setup__add-player').click()
      await page.locator('.setup__start').click()
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!) as { game: { players: Array<Record<string, unknown>> } & Record<string, unknown> }
        // Everybody but the owner stands before Oriental Avenue, one of them on the other side of GO.
        const positions = [0, 38, 2, 3, 4, 1]
        Object.assign(save.game, { current: 0, phase: 'roll', dice: null, owners: { 6: 0, 8: 0, 9: 0 } })
        save.game.players.forEach((player, seat) => Object.assign(player, { position: positions[seat] }))
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      const open = (index: number) => page.locator('.board > .space').nth(index).locator('.space__details-trigger').click()
      const reach = page.locator('.space-dialog [data-fact="reach"]')

      await open(6)
      await expect(reach.locator('dt')).toHaveText(reachTexts[locale].title)
      // The owner is not among them.
      await expect(reach.locator('.space-dialog__visitor > [aria-hidden]:nth-child(2)')).toHaveText(['14%', '8%', '6%', '3%', '11%'])
      const names = await reach.locator('.space-dialog__sr-only').allTextContents()
      expect(names[0]).toMatch(/2: 14\s?%$/)
      const layout = await page.locator('.space-dialog').evaluate((dialog) => ({
        cut: Array.from(dialog.querySelectorAll('[data-fact="reach"] dt, .space-dialog__visitor')).filter((part) => part.scrollWidth > part.clientWidth + 1 || part.getBoundingClientRect().right > dialog.getBoundingClientRect().right).length,
        sideways: dialog.scrollWidth > dialog.clientWidth,
      }))
      expect(layout).toEqual({ cut: 0, sideways: false })
      await page.screenshot({ path: `test-results/reach-${width}-${textSize}.png` })
      await page.keyboard.press('Escape')

      // Nobody comes this far with one roll.
      await open(31)
      await expect(page.locator('.space-dialog__facts')).toBeVisible()
      await expect(reach).toHaveCount(0)
    })
  })
}
