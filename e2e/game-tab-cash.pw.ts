import { test, expect } from './fixtures'

// Every player's cash is on screen, with the current player highlighted: in the Game tab, or in the cards above the board on phones.

type AxeWindow = {
  axe: {
    run: (context: string) => Promise<{
      violations: Array<{ id: string; nodes: Array<{ target: string[] }> }>
    }>
  }
}

const locales = [
  { code: 'en', label: 'Players’ cash' },
  { code: 'pl', label: 'Gotówka graczy' },
  { code: 'es', label: 'Dinero de los jugadores' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
// Starting cash, in each edition's currency and locale format ($1,500, 1.500 €, 1 500 zł…).
const startingCash = /^\D*1[\s.,\u00a0\u202f]?500\D*$/
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })

    test('the game shows the cash of all players in every language and edition', async ({ page }) => {
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__add-player').click()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          await expect(page.locator('#mobile-tab-game')).toHaveAttribute('aria-selected', 'true')
          const list = page.getByRole('list', { name: locale.label })
          await expect(list, `${label}: cash list`).toBeVisible()
          const rows = list.getByRole('listitem')
          await expect(rows, `${label}: one row per player`).toHaveCount(3)
          for (let index = 0; index < 3; index++) {
            await expect(rows.nth(index).locator('.panel__cash-amount, .player-hud__cash'), `${label}: player ${index + 1} cash`).toHaveText(startingCash)
          }
          await expect(rows.nth(0), `${label}: current player`).toHaveAttribute('aria-current', 'true')

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run(document.querySelector('.player-hud') ? '.player-hud' : '.panel__cash-list'))
          const violations = audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) }))
          expect(violations, `${label}: ${JSON.stringify(violations)}`).toEqual([])
        }
      }
    })
  })
}
