import { test, expect } from './fixtures'
import { openPlayers } from './helpers'

// Stage 58: the Players tab shows a readable jail badge and owned properties as colour chips.

type AxeWindow = {
  axe: {
    run: (context: string, options?: object) => Promise<{
      violations: Array<{ id: string; nodes: Array<{ target: string[]; failureSummary: string | null }> }>
    }>
  }
}

const locales = [
  { code: 'en', jail: 'In Jail · 3 attempts left' },
  { code: 'pl', jail: 'W więzieniu · pozostały 3 próby' },
  { code: 'es', jail: 'En la cárcel · quedan 3 intentos' },
] as const
const editions = ['usa', 'europe', 'poland'] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    // Anna owns space 3 (no decision after her 1 + 2); Bartek starts on 25 and rolls 2 + 3 onto Go To Jail.
    test.use({
      viewport,
      e2eConfig: {
        propertyOwners: { 3: 0, 5: 0 },
        mortgagedProperties: [5],
        playerPositions: [0, 25],
        dice: [1, 2, 2, 3],
      },
    })

    for (const locale of locales) {
      test(`jail badge and property chips are axe-clean in every edition, ${locale.code}`, async ({ game, page }) => {
        void game // installs the fixture before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          const names = page.locator('form.setup input[type="text"]')
          await names.nth(0).fill('Anna')
          await names.nth(1).fill('Bartek')
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          // Anna: roll and end the turn; Bartek: roll onto Go To Jail.
          await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLButtonElement) => button.click())
          await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
          await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLButtonElement) => button.click()) // End turn
          await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLButtonElement) => button.click()) // Roll
          await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })

          await page.locator('#mobile-tab-players').click()
          const players = page.locator('#mobile-players-panel')
          await expect(players.locator('.panel__badge--jail'), `${label}: jail badge`).toHaveText(new RegExp(locale.jail))
          await openPlayers(page)
          await expect(players.locator('.panel__owned-chip'), `${label}: Anna's chips`).toHaveCount(2)
          await expect(players.locator('.panel__owned-chip.is-mortgaged'), `${label}: mortgaged chip`).toHaveCount(1)

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('#mobile-players-panel'))
          const violations = audit.violations.map((violation) => ({
            id: violation.id,
            nodes: violation.nodes.map((node) => `${node.target.join(' ')}: ${node.failureSummary}`),
          }))
          expect(violations, `${label}: ${JSON.stringify(violations, null, 2)}`).toEqual([])
        }
      })
    }
  })
}
