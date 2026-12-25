import { test, expect } from './fixtures'

// Game over on a phone: the winner, both tables without sideways scrolling, New game always in view.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of [{ width: 390, height: 664 }, { width: 360, height: 640 }]) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // The last round of ten: each of four players pays Income Tax and ends the turn.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { round: 10, dice: Array.from({ length: 8 }, (_, index) => (index % 2 ? 3 : 1)), playerCash: [12_345, 9_876, 10_500, 8_000] } })

      test('four players fit with text of 24px', async ({ game, page }) => {
        void game
        const session = await page.context().newCDPSession(page)
        await session.send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
        for (const [index, name] of ['Aleksandra', 'Maksymilian', 'Bartholomew', 'Esperanza'].entries()) await page.locator('.setup__player-name').nth(index).fill(name)
        await page.locator('input[name="game-length"][value="rounds"]').check({ force: true })
        await page.locator('input[name="round-limit"][value="10"]').check({ force: true })
        await page.locator('.setup__start').tap()
        for (let step = 0; step < 8; step++) await page.locator('.mobile-action-bar__actions > button').first().tap()
        const dialog = page.locator('.panel__game-over')
        await expect(dialog).toBeVisible()
        expect(await dialog.locator('.panel__standings-scroll').evaluateAll((regions) => regions.map((region) => region.scrollWidth - region.clientWidth))).toEqual([0, 0])
        const overlaps = await dialog.locator('.panel__standings tbody tr:has([role=rowheader])').evaluateAll((rows) => rows.filter((row) => {
          const cells = Array.from(row.children).filter((cell) => cell.checkVisibility()).map((cell) => cell.getBoundingClientRect())
          return cells.some((cell, index) => cells.slice(index + 1).some((other) => Math.min(cell.right, other.right) - Math.max(cell.left, other.left) > 1 && Math.min(cell.bottom, other.bottom) - Math.max(cell.top, other.top) > 1))
        }).length)
        expect(overlaps, 'rows with amounts on top of each other').toBe(0)
      })

      test('four players fit without sideways scrolling', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__add-player').tap()
          await page.locator('.setup__add-player').tap()
          await page.locator('input[name="game-length"][value="rounds"]').check()
          await page.locator('input[name="round-limit"][value="10"]').check()
          for (const [index, name] of ['Aleksandra', 'Maksymilian', 'Bartholomew', 'Esperanza'].entries()) await page.locator('.setup__player-name').nth(index).fill(name)
          await page.locator('.setup__start').tap()
          for (let step = 0; step < 8; step++) await page.locator('.mobile-action-bar__actions > button').first().tap()

          const dialog = page.locator('.panel__game-over')
          await expect(dialog, label).toBeVisible()
          const tables = await dialog.locator('.panel__standings-scroll').evaluateAll((regions) => regions.map((region) => region.scrollWidth - region.clientWidth))
          expect(tables, `${label}: hidden width of the tables`).toEqual([0, 0])
          const lines = await dialog.locator('.panel__standings td:not(:has(.panel__standings-token))').evaluateAll((cells) => cells.filter((cell) => {
            const range = document.createRange()
            range.selectNodeContents(cell)
            return new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size > 1
          }).map((cell) => cell.textContent))
          expect(lines, `${label}: amounts broken over two lines`).toEqual([])
          const names = await dialog.locator('.panel__standings tbody th[role=rowheader]').evaluateAll((cells) => cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 1 || cell.getBoundingClientRect().height > 1.9 * parseFloat(getComputedStyle(cell).fontSize)).map((cell) => cell.textContent))
          expect(names, `${label}: names cut or broken`).toEqual([])
          await expect(dialog.getByRole('columnheader', { name: 'Maksymilian' }), label).toBeAttached()
          await expect(dialog.locator('.panel__new-game'), label).toBeInViewport({ ratio: 1 })

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__game-over'))
          expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])
          await page.screenshot({ path: `test-results/game-over-${viewport.width}-${locale}-${edition}.png` })
          await dialog.locator('.panel__new-game').tap()
          await expect(page.locator('form.setup'), label).toBeVisible()
        }
      })
    })
  }
}
