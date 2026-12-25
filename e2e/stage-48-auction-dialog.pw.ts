import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Stage 48: the auction dialog is readable, has one set of bid controls and blocks the board.

type AxeWindow = {
  axe: {
    run: (context: string) => Promise<{
      violations: Array<{ id: string; nodes: Array<{ target: string[]; failureSummary: string | null }> }>
    }>
  }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
] as const

async function openAuction(page: Page, locale: string, edition: string) {
  await page.goto('/')
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  const names = page.locator('form.setup input[type="text"]')
  await names.nth(0).fill('Anna')
  await names.nth(1).fill('Bartek')
  await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
  await expect(page.locator('.board')).toBeVisible()
  // Language-neutral controls: the roll button and the purchase dialog's Pass button.
  await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLButtonElement) => button.click())
  const pass = page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary')
  await expect(pass).toBeVisible({ timeout: 8_000 })
  await pass.click()
  const auction = page.locator('[data-game-sheet="auction"]')
  await expect(auction).toBeVisible()
  return auction
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.name} auction dialog`, () => {
    test.use({ e2eConfig: { dice: Array.from({ length: 40 }, (_, index) => (index % 2 === 0 ? 1 : 2)) } })

    test('is axe-clean, shows one set of bid controls and blocks other dialogs in every language and edition', async ({ game, page }) => {
      void game // installs the deterministic dice before the app loads
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.name} ${locale}/${edition}`
          const auction = await openAuction(page, locale, edition)

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="auction"]'))
          const violations = audit.violations.map((violation) => ({
            id: violation.id,
            nodes: violation.nodes.map((node) => `${node.target.join(' ')}: ${node.failureSummary}`),
          }))
          expect(violations, `${label}: ${JSON.stringify(violations, null, 2)}`).toEqual([])

          const visibleCount = (selector: string) => page.locator(selector).evaluateAll((elements) =>
            elements.filter((element) => {
              const box = element.getBoundingClientRect()
              const style = getComputedStyle(element)
              return box.width > 0 && box.height > 0 && style.visibility !== 'hidden'
            }).length)
          expect(await visibleCount('input[type="number"]'), `${label}: visible bid inputs`).toBe(1)
          expect(await visibleCount('.panel__auction-drop, .board-center-actions__secondary'), `${label}: visible drop-out buttons`).toBe(1)
          await expect(auction.locator('.panel__auction-mortgage'), `${label}: mortgage note on an unmortgaged property`).toHaveCount(0)
          await expect(auction.locator('.panel__auction-participants li'), `${label}: participants listed`).toHaveCount(2)

          // Click a board space behind the dialog: the backdrop must swallow the click.
          const space = page.locator('.space__details-trigger').nth(15)
          const box = (await space.boundingBox())!
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
          await expect(page.locator('.space-dialog'), `${label}: a property dialog opened over the auction`).toHaveCount(0)
          await expect(auction, `${label}: auction dialog stays open`).toBeVisible()
        }
      }
    })
  })
}
