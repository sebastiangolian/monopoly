import { test, expect } from './fixtures'

for (const width of [280, 320, 360, 390, 412]) {
  for (const players of [2, 3, 4]) {
    test.describe(`${width} px, ${players} players`, () => {
      test.use({ viewport: { width, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], playerCash: [12345, 8765, 10250, 1500].slice(0, players) } })

      test('every card shows its whole cash beside the settings with the text at 150%', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.goto('/')
        await page.locator('input[name="board-edition"][value="poland"]').evaluate((input: HTMLInputElement) => input.click())
        for (let count = 2; count < players; count++) await page.locator('.setup__add-player').evaluate((button: HTMLElement) => button.click())
        await page.locator('.setup__start').tap()
        const cards = page.locator('.player-hud__card')
        await expect(cards).toHaveCount(players)
        const measured = await page.evaluate(() => {
          const settings = document.querySelector('.header__settings-button')!.getBoundingClientRect()
          return Array.from(document.querySelectorAll<HTMLElement>('.player-hud__card')).map((card) => {
            const cash = card.querySelector<HTMLElement>('.player-hud__cash')!
            return { beside: card.getBoundingClientRect().right <= settings.left, whole: cash.scrollWidth <= cash.clientWidth + 1, readable: parseFloat(getComputedStyle(cash).fontSize) >= 9 }
          })
        })
        await page.screenshot({ path: `test-results/large-cards-${width}-${players}.png` })
        expect(measured).toEqual(Array(players).fill({ beside: true, whole: true, readable: true }))
      })
    })
  }
}
