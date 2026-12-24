import { test, expect } from './fixtures'

// Optional game length: the round counter on the Game tab and the end by highest net worth.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = [
  { code: 'en', counter: 'Round 10 of 10', reached: 'The last round is over.', inGame: 'In the game' },
  { code: 'pl', counter: 'Runda 10 z 10', reached: 'Ostatnia runda dobiegła końca.', inGame: 'W grze' },
  { code: 'es', counter: 'Ronda 10 de 10', reached: 'Ha terminado la última ronda.', inGame: 'En juego' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

// Each player rolls onto a space they own, so neither turn needs a decision.
// The poorer player in cash owns more, and wins.
test.use({ e2eConfig: { round: 10, dice: [1, 2, 4, 5], propertyOwners: { 3: 0, 9: 1, 39: 1 }, playerCash: [1000, 900] } })

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const [index, locale] of locales.entries()) {
    test.describe(`${viewport.width}x${viewport.height} ${locale.code}`, () => {
      test.use({ viewport })

      test('a game with a round limit ends after the last round', async ({ game, page }) => {
        void game
        const edition = editions[index]
        const label = `${viewport.width} ${locale.code}/${edition}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        const choices = page.locator('.setup__length label')
        await page.locator('input[name="round-limit"][value="10"]').check()
        const cut = await choices.evaluateAll((labels) => labels.filter((item) => item.scrollWidth > item.clientWidth).map((item) => `${item.textContent}: ${item.scrollWidth}/${item.clientWidth}`))
        expect(cut, `${label}: cut game length labels`).toEqual([])
        await page.locator('.setup__player-name').nth(0).fill('Ann')
        await page.locator('.setup__player-name').nth(1).fill('Bob')
        await page.locator('.setup__start').click()
        await expect(page.locator('.panel__round, .phone-status__round').filter({ visible: true }), `${label}: round counter`).toHaveText(locale.counter)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        const counterAudit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run(document.querySelector('.player-hud') ? '.phone-status__round' : '.panel__round'))
        expect(counterAudit.violations.map((violation) => violation.id), `${label}: round counter`).toEqual([])

        // Roll and end the turn for both players.
        for (let action = 0; action < 4; action++) {
          await page.locator('.panel__actions button').first().evaluate((button: HTMLButtonElement) => button.click())
        }

        const result = page.locator('.panel__game-over')
        await expect(result, `${label}: game over`).toBeVisible()
        await expect(result.locator('.panel__winner'), `${label}: winner`).toContainText('Bob')
        await expect(result.locator('.panel__round-limit-reached'), `${label}: reason`).toContainText(locale.reached)
        await expect(result.locator('tbody tr').nth(1), `${label}: runner-up`).toContainText(locale.inGame)

        // The deciding column is visible without scrolling the table.
        const gap = await result.evaluate((dialog) => {
          const cell = dialog.querySelector('tbody tr td:nth-child(3)')!.getBoundingClientRect()
          return dialog.querySelector('.panel__standings-scroll')!.getBoundingClientRect().right - cell.right
        })
        expect(gap, `${label}: net worth column is cut by ${-gap}px`).toBeGreaterThanOrEqual(0)

        const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__game-over'))
        const violations = audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) }))
        expect(violations, `${label}: ${JSON.stringify(violations)}`).toEqual([])

        // The finished game is saved like any other.
        await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save') ?? 'null')?.game)
        expect(saved?.phase, `${label}: saved phase`).toBe('gameOver')
      })
    })
  }
}
