import { test, expect } from './fixtures'

// Player 2 has every house of the bank, so the hotels of Player 1 cannot be swapped for houses one by one.
const e2eConfig = {
  dice: [5, 6] as [number, number],
  propertyOwners: { 37: 0, 39: 0, 11: 1, 13: 1, 14: 1, 16: 1, 18: 1, 19: 1, 21: 1, 23: 1, 24: 1 },
  buildings: { 37: 'hotel', 39: 'hotel', 11: 4, 13: 4, 14: 4, 16: 4, 18: 4, 19: 4, 21: 3, 23: 3, 24: 2 } as Record<number, number | 'hotel'>,
  playerCash: [100, 1500],
}

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [568, 320, 16, 'es', 'light'], [640, 360, 16, 'es', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig })
    test('hotels pay a debt although the bank has no houses', async ({ game, page, browserName }) => {
      void game
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      const bar = page.locator('.mobile-action-bar__actions > button')
      await bar.first().click()
      await page.locator('.panel__debt-manage').click()
      await expect(page.locator('.panel__property-item').first().getByRole('button').and(page.locator(':enabled'))).toHaveCount(0)
      const sell = page.locator('[data-action="sell-group"]')
      await expect(sell).toContainText(/1[.,\s]?000/)
      expect(await sell.evaluate((button) => button.scrollWidth <= button.clientWidth + 1)).toBe(true)
      expect(await page.locator('.panel__properties').evaluate((tab) => tab.scrollWidth <= tab.clientWidth)).toBe(true)
      const words = await page.locator('.mobile-action-bar__actions').evaluate((element) => {
        const height = element.closest('.mobile-action-bar')!.getBoundingClientRect().height
        return [...element.querySelectorAll('button')].filter((button) => button.checkVisibility() && (button.scrollWidth > button.clientWidth + 1 || button.getBoundingClientRect().height > height)).map((button) => button.textContent)
      })
      expect(words, 'every label fits its button').toEqual([])
      await page.screenshot({ path: `test-results/sell-${width}.png` })
      await sell.click()
      await expect(sell).toHaveCount(0)
      await expect(bar.first()).toBeEnabled()
      await bar.first().click()
      await expect.poll(() => page.evaluate(() => {
        const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        return [game.phase, game.players[0].cash, game.players[0].bankrupt]
      })).toEqual(['endTurn', 475, false])
      await page.locator('#mobile-tab-log').click()
      await page.screenshot({ path: `test-results/sold-${width}.png` })
    })
  })
}
