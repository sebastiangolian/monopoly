import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Stage 59: the new game screen uses the shared control styles and starts with one tap.

type AxeWindow = {
  axe: {
    run: (context: string) => Promise<{
      violations: Array<{ id: string; nodes: Array<{ target: string[]; failureSummary: string | null }> }>
    }>
  }
}

const locales = [
  { code: 'en', start: 'Start game', add: 'Add player', resume: 'Resume game' },
  { code: 'pl', start: 'Rozpocznij grę', add: 'Dodaj gracza', resume: 'Wznów grę' },
  { code: 'es', start: 'Iniciar partida', add: 'Añadir jugador', resume: 'Reanudar partida' },
] as const
const editions = ['usa', 'europe', 'poland', 'spain'] as const

/** Computed styles that show browser-default controls, printed in failure messages. */
function setupStyles(page: Page) {
  return page.locator('form.setup').evaluate((form) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--color-primary)'
    document.body.append(probe)
    const primary = getComputedStyle(probe).color
    probe.remove()
    const start = form.querySelector('.setup__start')!
    return {
      primary,
      start: getComputedStyle(start).backgroundColor,
      defaultBorders: Array.from(form.querySelectorAll('fieldset'))
        .filter((fieldset) => getComputedStyle(fieldset).borderTopStyle === 'groove')
        .map((fieldset) => fieldset.className),
      visibleRadios: Array.from(form.querySelectorAll('input[type="radio"]'))
        .filter((radio) => getComputedStyle(radio).opacity !== '0').length,
      selects: form.querySelectorAll('select').length,
    }
  })
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}x${viewport.height}: styled setup in every language and edition, started with one tap`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
    for (const locale of locales) {
      for (const edition of editions) {
        const label = `${viewport.width} ${locale.code}/${edition}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.getByRole('button', { name: locale.add }).click()
        await page.locator('input[name="player-controller-2"][value="computer"]').check()

        // The pointer may just have left the button, which fades back to its colour.
        await expect.poll(async () => { const { start, primary } = await setupStyles(page); return start === primary }, label).toBe(true)
        const styles = await setupStyles(page)
        const detail = JSON.stringify(styles)
        expect(styles.start, `${label}: Start game is not primary (${detail})`).toBe(styles.primary)
        expect(styles.defaultBorders, `${label}: fieldsets with browser borders (${detail})`).toEqual([])
        expect(styles.visibleRadios, `${label}: browser radios visible (${detail})`).toBe(0)
        expect(styles.selects, `${label}: only the computer difficulty select (${detail})`).toBe(1)

        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('form.setup'))
        const violations = audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) }))
        expect(violations, `${label}: ${JSON.stringify(violations)}`).toEqual([])

        // One tap, no typing: the default names start the game.
        await page.getByRole('button', { name: locale.start }).click()
        await expect(page.locator('.board'), `${label}: game started`).toBeVisible()
        await expect(page.locator('.panel__players')).toContainText(locale.code === 'pl' ? 'Gracz 1' : locale.code === 'es' ? 'Jugador 1' : 'Player 1')
      }
    }
  })
}

test('a saved game shows Resume game as the primary action', async ({ game, page }) => {
  await game.startGame()
  await page.reload()
  const resume = page.getByRole('button', { name: 'Resume game' })
  await expect(resume).toBeVisible()
  const colours = await resume.evaluate((button) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--color-primary)'
    document.body.append(probe)
    const primary = getComputedStyle(probe).color
    probe.remove()
    return { primary, background: getComputedStyle(button).backgroundColor }
  })
  expect(colours.background, JSON.stringify(colours)).toBe(colours.primary)
})
