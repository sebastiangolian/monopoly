import { test, expect } from './fixtures'

for (const [width, height, textSize, locale] of [[390, 740, 16, 'es'], [360, 640, 16, 'pl'], [280, 653, 16, 'es'], [390, 740, 24, 'pl'], [844, 390, 16, 'en'], [1280, 800, 16, 'es']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100 })
    test('the Spanish board is chosen beside the others', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      const cutNames = (selector: string) => page.locator(selector).evaluateAll((names) => names.filter((name) => {
        const range = document.createRange()
        range.selectNodeContents(name)
        const [text, card] = [range.getBoundingClientRect(), name.closest('label')!.getBoundingClientRect()]
        return range.getClientRects().length > 1 || text.left < card.left || text.right > card.right
      }).map(({ textContent }) => textContent))
      await expect(page.locator('.setup__edition strong')).toHaveCount(5)
      expect(await cutNames('.setup__edition strong')).toEqual([])

      // The player's own board can take its money and cards from Spain; the four choices stand in one row, or two by two.
      await page.locator('.setup__edition--own input').click()
      const bases = page.locator('.own-board__base label')
      await expect(bases).toHaveCount(4)
      expect(new Set(await bases.evaluateAll((labels) => labels.map((label) => Math.round(label.getBoundingClientRect().top)))).size).toBe(width / textSize < 21 ? 2 : 1)
      expect(await cutNames('.own-board__base label > span')).toEqual([])
      await page.screenshot({ path: `test-results/spain-${width}-${textSize}-own.png` })
      await page.keyboard.press('Escape')

      await page.locator('input[name="board-edition"][value="spain"]').check()
      await page.locator('.setup__start').click()
      await expect(page.locator('.player-hud__cash').first()).toHaveText('1.500 €')
      await expect(page.locator('.phone-space-card')).toContainText('SALIDA')
      await expect(page.locator('.board > .space').nth(39)).toContainText('Madrid')
    })
  })
}
