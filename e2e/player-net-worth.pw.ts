import { test, expect } from './fixtures'

// The Players tab shows each player's net worth: cash, spaces and buildings.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = [
  { code: 'en', label: 'Net worth' },
  { code: 'pl', label: 'Majątek netto' },
  { code: 'es', label: 'Patrimonio neto' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

test.use({ e2eConfig: { propertyOwners: { 5: 1 }, playerCash: [1000, 700] } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })

    test('the Players tab shows the net worth in every language and edition', async ({ game, page }) => {
      void game
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__start').click()
          await page.locator('#mobile-tab-players').click()

          const worth = page.locator('.panel__players .panel__net-worth')
          await expect(worth, `${label}: one line per player`).toHaveCount(2)
          await expect(worth.nth(0), `${label}: cash only`).toContainText(locale.label)
          await expect(worth.nth(0), `${label}: cash only`).toContainText(/1[\s.,\u00a0\u202f]?000/)
          await expect(worth.nth(1), `${label}: cash and a railroad for 200`).toContainText(/900/)

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('#mobile-players-panel'))
          const violations = audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) }))
          expect(violations, `${label}: ${JSON.stringify(violations)}`).toEqual([])
        }
      }
    })
  })
}
