import { test, expect } from './fixtures'

// The purchase dialog shows the cash left after buying and says that passing starts an auction.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = [
  { code: 'en', pass: 'Pass – start auction', after: 'Cash after purchase:' },
  { code: 'pl', pass: 'Pas – licytacja', after: 'Gotówka po zakupie:' },
  { code: 'es', pass: 'Pasar – subastar', after: 'Dinero tras la compra:' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

test.use({ e2eConfig: { dice: [1, 2] } })

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale.code}`, () => {
      test.use({ viewport })

      test('the purchase dialog explains both choices', async ({ game, page }) => {
        void game
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__start').click()
          await page.locator('.board-center-actions button, .mobile-action-bar button').filter({ visible: true }).first().click()

          const dialog = page.locator('[data-game-sheet="purchase"]')
          await expect(dialog, `${label}: dialog`).toBeVisible()
          await expect(dialog.locator('.panel__purchase-cash'), `${label}: cash left`).toContainText(locale.after)
          // The third space costs 60 of the 1500 starting cash in every edition.
          await expect(dialog.locator('.panel__purchase-cash'), `${label}: amount left`).toContainText(/1[\s.,\u00a0\u202f]?440/)

          const pass = dialog.getByRole('button', { name: locale.pass })
          await expect(pass, `${label}: pass button`).toBeVisible()
          const overflow = await pass.evaluate((button) => button.scrollWidth - button.clientWidth)
          expect(overflow, `${label}: pass button text overflows by ${overflow}px`).toBeLessThanOrEqual(0)

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="purchase"]'))
          const violations = audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) }))
          expect(violations, `${label}: ${JSON.stringify(violations)}`).toEqual([])

          await pass.click()
          await expect(page.locator('[data-game-sheet="auction"]'), `${label}: auction starts`).toBeVisible()
        }
      })
    })
  }
}
