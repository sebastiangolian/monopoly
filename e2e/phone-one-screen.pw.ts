import { test, expect } from './fixtures'

// The phone game is one fixed screen: the players' cards, the board, the action bar and the navigation.
// The page never scrolls. The other tabs open as sheets over the board and scroll on their own.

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
      test(`the players, the board, the action and the navigation share one fixed screen (${locale.code})`, async ({ page }) => {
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
              cardsBottom: rect('.player-hud').bottom, boardTop: rect('.board').top, boardBottom: rect('.board').bottom, boardWidth: rect('.board').width,
              barTop: rect('.mobile-action-bar').top, barBottom: rect('.mobile-action-bar').bottom,
              tabsTop: rect('.mobile-panel-tabs').top, tabsBottom: rect('.mobile-panel-tabs').bottom,
              buttonHeight: rect('.mobile-action-bar__actions > button').height, screen: window.innerHeight,
              overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              overflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
            }
          })
          const start = await box()
          const context = `${label}: ${JSON.stringify(start)}`
          expect(start.cardsBottom, context).toBeLessThanOrEqual(64)
          expect(start.boardTop, context).toBeGreaterThanOrEqual(start.cardsBottom)
          expect(start.boardWidth, context).toBeGreaterThanOrEqual(viewport.width - 16)
          expect(start.barTop, context).toBeGreaterThanOrEqual(start.boardBottom)
          expect(start.tabsTop, context).toBeGreaterThanOrEqual(start.barBottom - 1)
          expect(Math.abs(start.tabsBottom - start.screen), context).toBeLessThanOrEqual(1)
          expect(start.buttonHeight, context).toBeGreaterThanOrEqual(44)
          expect(start.overflowX, context).toBeLessThanOrEqual(0)
          expect(start.overflowY, context).toBeLessThanOrEqual(0)
          await expect(page.locator('.board-viewport__controls'), `${label}: zoom controls at rest`).toHaveCSS('opacity', '0')

          for (const [name, id] of [[locale.properties, 'properties'], [locale.players, 'players'], [locale.log, 'log']] as const) {
            await page.getByRole('tab', { name }).click()
            const sheet = page.locator(`#mobile-${id}-panel`)
            await expect(sheet, `${label}: ${name}`).toBeInViewport({ ratio: 1 })
            const open = await sheet.evaluate((element) => ({ top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom }))
            expect(open.top, `${label}: ${name} covers the players' cards ${JSON.stringify(open)}`).toBeGreaterThanOrEqual(start.cardsBottom - 1)
            expect(open.bottom, `${label}: ${name} covers the action bar ${JSON.stringify(open)}`).toBeLessThanOrEqual(start.barTop + 1)
            expect(await box(), `${label}: ${name} moved the board`).toEqual(start)
          }
          // A second tap on the open tab closes its sheet.
          await page.getByRole('tab', { name: locale.log }).click()
          await expect(page.locator('#mobile-log-panel'), `${label}: log closed`).toBeHidden()
          await expect(page.getByRole('tab', { name: locale.game, exact: true })).toHaveAttribute('aria-selected', 'true')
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
    // On the free table, above the space card and the dice.
    const table = { x: stage.x + stage.width * 0.25, y: stage.y + stage.height * 0.19 }
    await page.touchscreen.tap(table.x, table.y)
    await page.touchscreen.tap(table.x, table.y)
    await expect(page.locator('.board-viewport__zoom')).toHaveText('200%')
    await expect(controls).toHaveCSS('opacity', '1')
    await page.getByRole('button', { name: 'Fit board' }).tap()
    await page.locator('.board-viewport__stage').focus()
    await expect(page.locator('.board-viewport__zoom')).toHaveText('100%')
    await expect(controls).toHaveCSS('opacity', '0')
  })

  test('two quick taps on the dice roll them and do not zoom', async ({ game, page }) => {
    await game.startGame()
    const dice = (await page.locator('.phone-status__dice').boundingBox())!
    await page.touchscreen.tap(dice.x + dice.width / 2, dice.y + dice.height / 2)
    await page.touchscreen.tap(dice.x + dice.width / 2, dice.y + dice.height / 2)
    await expect(page.locator('.phone-status__dice')).toHaveAttribute('data-rolled', 'true')
    await expect(page.locator('.board-viewport__zoom')).toHaveText('100%')
  })
})
