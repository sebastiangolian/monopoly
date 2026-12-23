import { test, expect } from './fixtures'

// A whole turn fits on one phone screen: header, full-width board, tabs and the action bar.
// Opening another tab brings its content up to the tabs; the Game tab brings the board back.

const locales = [
  { code: 'en', properties: 'Properties', players: 'Players', log: 'Log', game: 'Game' },
  { code: 'pl', properties: 'Nieruchomości', players: 'Gracze', log: 'Dziennik', game: 'Gra' },
  { code: 'es', properties: 'Propiedades', players: 'Jugadores', log: 'Registro', game: 'Juego' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
// 390x664 and 360x640 are typical phone browsers with the address bar showing.
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }, { width: 412, height: 915 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    for (const locale of locales) {
      test(`the board uses the full width and the tabs and action stay on screen (${locale.code})`, async ({ page }) => {
        for (const edition of editions) {
          const label = `${viewport.width}x${viewport.height} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await expect(page.locator('.board')).toBeVisible()

          const box = () => page.evaluate(() => {
            const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
            return {
              boardTop: rect('.board').top, boardBottom: rect('.board').bottom, boardWidth: rect('.board').width,
              tabsTop: rect('.mobile-panel-tabs').top, tabsBottom: rect('.mobile-panel-tabs').bottom,
              barTop: rect('.mobile-action-bar').top, buttonHeight: rect('.mobile-action-bar__actions > button').height,
              overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            }
          })
          const start = await box()
          expect(start.boardTop, `${label}: ${JSON.stringify(start)}`).toBeLessThanOrEqual(56)
          expect(start.boardWidth, `${label}: ${JSON.stringify(start)}`).toBeGreaterThanOrEqual(viewport.width - 16)
          expect(start.tabsTop, `${label}: ${JSON.stringify(start)}`).toBeGreaterThanOrEqual(start.boardBottom)
          expect(start.tabsBottom, `${label}: ${JSON.stringify(start)}`).toBeLessThanOrEqual(start.barTop)
          expect(start.buttonHeight, label).toBeGreaterThanOrEqual(44)
          expect(start.overflow, label).toBeLessThanOrEqual(0)
          await expect(page.locator('.board-viewport__controls'), `${label}: zoom controls at rest`).toHaveCSS('opacity', '0')

          for (const name of [locale.properties, locale.players, locale.log]) {
            await page.getByRole('tab', { name }).click()
            await expect.poll(async () => Math.abs((await box()).tabsTop), { message: `${label}: ${name} scrolled into view` }).toBeLessThanOrEqual(2)
          }
          await page.getByRole('tab', { name: locale.game, exact: true }).click()
          await expect.poll(async () => (await box()).boardTop, { message: `${label}: board back` }).toBe(start.boardTop)
        }
      })
    }
  })
}

test.describe('390x664 zoom', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

  test('zooming in shows the controls and Fit board hides them again', async ({ game, page }) => {
    await game.startGame()
    const controls = page.locator('.board-viewport__controls')
    const stage = (await page.locator('.board-viewport__stage').boundingBox())!
    const centre = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 }
    await page.touchscreen.tap(centre.x, centre.y)
    await page.touchscreen.tap(centre.x, centre.y)
    await expect(page.locator('.board-viewport__zoom')).toHaveText('200%')
    await expect(controls).toHaveCSS('opacity', '1')
    await page.getByRole('button', { name: 'Fit board' }).tap()
    await page.locator('.board-viewport__stage').focus()
    await expect(page.locator('.board-viewport__zoom')).toHaveText('100%')
    await expect(controls).toHaveCSS('opacity', '0')
  })
})
