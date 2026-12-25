import { test, expect } from './fixtures'

// The game over dialog summarises the game: one column per player and the best-earning space.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = [
  { code: 'en', heading: 'Game statistics', best: 'Most rent earned' },
  { code: 'pl', heading: 'Statystyki gry', best: 'Najwięcej czynszu' },
  { code: 'es', heading: 'Estadísticas de la partida', best: 'Más alquiler' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

// Last round: Ann pays Bob rent on space 3, then Bob lands on his own space 9.
test.use({ e2eConfig: { round: 10, dice: [1, 2, 4, 5], propertyOwners: { 3: 1, 9: 1 } } })

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const [index, locale] of locales.entries()) {
    test.describe(`${viewport.width}x${viewport.height} ${locale.code}`, () => {
      test.use({ viewport })

      test('the game over dialog shows the statistics and keeps New game reachable', async ({ game, page }) => {
        void game
        const edition = editions[index]
        const label = `${viewport.width} ${locale.code}/${edition}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.locator('input[name="game-length"][value="rounds"]').check()
        await page.locator('input[name="round-limit"][value="10"]').check()
        await page.locator('.setup__player-name').nth(0).fill('Ann')
        await page.locator('.setup__player-name').nth(1).fill('Bob')
        await page.locator('.setup__start').click()
        for (let action = 0; action < 4; action++) {
          await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLButtonElement) => button.click())
        }

        const dialog = page.locator('.panel__game-over')
        const table = dialog.getByRole('table', { name: locale.heading })
        await expect(table, `${label}: statistics`).toBeVisible()
        await expect(table.getByRole('columnheader'), `${label}: players`).toHaveText(['Ann', 'Bob'])
        // Rent for space 3 without buildings is 4 in every edition.
        await expect(table.locator('tbody tr').nth(0).locator('td'), `${label}: rent collected`).toHaveText([/^\D*0\D*$/, /^\D*4\D*$/])
        await expect(table.locator('tbody tr').nth(1).locator('td'), `${label}: rent paid`).toHaveText([/^\D*4\D*$/, /^\D*0\D*$/])
        await expect(dialog.locator('[data-highlight="bestSpace"]'), `${label}: best space`).toContainText(locale.best)

        const width = await table.evaluate((element) => ({ table: element.scrollWidth, visible: element.parentElement!.clientWidth }))
        expect(width.table, `${label}: two players must fit without scrolling (${JSON.stringify(width)})`).toBeLessThanOrEqual(width.visible)

        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__game-over'))
        const violations = audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) }))
        expect(violations, `${label}: ${JSON.stringify(violations)}`).toEqual([])

        await page.screenshot({ path: `test-results/statistics-${viewport.width}-${locale.code}.png` })
        await dialog.locator('.panel__new-game').click()
        await expect(page.locator('form.setup'), `${label}: new game screen`).toBeVisible()
      })
    })
  }
}
