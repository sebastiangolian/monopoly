import { expect, test } from './fixtures'

const NAMES = ['Aleksandra Konstancja', 'Maksymilian', 'Bartholomew', 'Esperanza']
const VIEWPORTS = [
  { width: 360, height: 560 },
  { width: 390, height: 740 },
  { width: 640, height: 360 },
  { width: 844, height: 390 },
]

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { playerCash: [12_840, 10_340, 11_007, 22_650] } })

    for (const players of [3, 4]) {
      test(`the cards of ${players} rich players show the whole cash on every tab`, async ({ game, page }) => {
        void game // installs the prepared cash before the app loads
        await page.addInitScript(() => localStorage.clear())
        for (const edition of ['usa', 'europe', 'poland']) {
          await page.goto('/')
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          for (let count = 2; count < players; count += 1) await page.locator('.setup__add-player').click()
          const inputs = page.locator('form.setup input[type="text"]')
          for (let index = 0; index < players; index += 1) await inputs.nth(index).fill(NAMES[index])
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          for (const tab of ['game', 'players', 'properties', 'log']) {
            await page.locator(`#mobile-tab-${tab}`).tap()
            const cards = await page.evaluate(() => {
              const settings = document.querySelector('.header__settings-button')!.getBoundingClientRect()
              return Array.from(document.querySelectorAll('.player-hud__card')).map((card) => {
                const box = card.getBoundingClientRect()
                const cash = card.querySelector('.player-hud__cash')!
                const range = document.createRange()
                range.selectNodeContents(cash)
                const text = range.getBoundingClientRect()
                const beside = box.right <= settings.left || box.bottom <= settings.top || box.top >= settings.bottom
                return text.width > 0 && text.left >= box.left && text.right <= box.right + 0.5 && cash.scrollWidth <= cash.clientWidth + 1 && beside && box.right <= innerWidth && box.top >= 0
              })
            })
            expect(cards, `${edition}, ${tab}`).toEqual(Array(players).fill(true))
          }
        }
      })
    }
  })
}
