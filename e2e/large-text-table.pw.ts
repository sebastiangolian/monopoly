import { test, expect } from './fixtures'

// With enlarged text the news about the others used to push the owner and the rent off the card of the space.
const owners = { 5: 1, 6: 1, 8: 1, 9: 1, 11: 2, 13: 2, 14: 2, 25: 1 }
for (const [width, height, textSize, players] of [[360, 640, 24, 4], [360, 640, 24, 6], [360, 640, 20, 6], [390, 740, 24, 4], [390, 740, 24, 6], [390, 740, 20, 6], [768, 1024, 24, 6], [844, 390, 24, 6], [1280, 800, 24, 4], [1280, 800, 24, 6]] as const) {
  test.describe(`${width}x${height} ${textSize} ${players} players`, () => {
    // Bob and Cara pay each other rent, the rest pay a tax, and the first player stands on Bob's railroad.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, e2eConfig: { propertyOwners: owners, playerPositions: [1, 7, 5, 0, 0, 0].slice(0, players), dice: Array.from({ length: players }, () => [1, 3]).flat() } })
    test('the card of the space keeps its owner and rent beside the news', async ({ game, page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      void game
      await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
      await page.goto('/')
      for (let player = 2; player < players; player++) await page.locator('.setup__add-player').click()
      await page.locator('.setup__start').click()
      const act = page.locator('.mobile-action-bar__actions > button').first()
      for (let player = 0; player < players; player++) {
        await expect(act).toHaveText('Rzuć kośćmi')
        await act.click()
        await expect(act).toHaveText('Zakończ turę')
        await act.click()
      }
      await expect(page.locator('.phone-status__recap > li')).toHaveCount(players - 1)
      const card = page.locator('.phone-space-card')
      await expect(card).toContainText('Czynsz: $50')
      await page.screenshot({ path: `test-results/large-table-${width}-${textSize}-${players}.png` })
      expect(await card.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const news = element.parentElement!.querySelector('.phone-status__recap')!.getBoundingClientRect()
        const lines = Array.from(element.querySelectorAll('.phone-status__space, .phone-space-card__detail')).map((line) => line.getBoundingClientRect())
        return { lines: lines.length, cut: lines.filter((line) => line.top < box.top || line.bottom > box.bottom + 1).length, underNews: box.bottom > news.top + 1 }
      })).toEqual({ lines: 2, cut: 0, underNews: false })
      expect(await page.locator('.phone-status__recap > li').evaluateAll((all) => all.filter((line) => line.getBoundingClientRect().height > 5).length)).toBeGreaterThan(0)
    })
  })
}
