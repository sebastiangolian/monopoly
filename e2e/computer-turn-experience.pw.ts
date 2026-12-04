import { test, expect } from './fixtures'
import { selectors } from './selectors'
import type { Page } from '@playwright/test'
import type { GameDriver } from './helpers'

test.describe('Stage 40 computer turn experience', () => {
  test.use({ e2eConfig: { dice: [2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3] } })

  async function startHumanVsThreeComputers(page: Page) {
    await page.goto('/')
    await selectors.select(page, 'Players').selectOption('4')
    await page.locator('input[name="player-controller-0"][value="human"]').check()
    for (const index of [1, 2, 3]) {
      await page.locator(`input[name="player-controller-${index}"][value="computer"]`).check()
    }
    for (let index = 0; index < 4; index++) {
      await selectors.textbox(page, `Player ${index + 1} name`).fill(
        ['Alice', 'Computer 2', 'Computer 3', 'Computer 4'][index],
      )
    }
    await selectors.button(page, 'Start game').click()
  }

  async function finishAliceTurn(game: GameDriver) {
    await game.roll()
    const mobileBuy = game.page.locator('.mobile-action-bar__actions').getByRole('button', { name: /^Buy/ })
    if (await mobileBuy.isVisible()) {
      await mobileBuy.click()
    } else {
      const desktopBuy = game.page.getByRole('button', { name: /^Buy .+ \(\$\d+\)$/ })
      if (await desktopBuy.isVisible()) await desktopBuy.click()
      else await game.page.getByRole('button', { name: 'Pass' }).click()
    }
    await game.endTurn()
  }

  async function computerControls(page: Page) {
    const desktop = page.locator('.computer-turn-controls--desktop')
    if (await desktop.isVisible()) return desktop
    return page.locator('.mobile-action-bar__computer')
  }

  test('Fast speed automatically resolves three computer turns and returns to the human without interaction', async ({ game, page }) => {
    await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'fast'))
    await startHumanVsThreeComputers(page)
    await finishAliceTurn(game)

    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 20_000 })
    await expect(selectors.events(page)).toContainText('Computer 2')
    await expect(selectors.events(page)).toContainText('Computer 3')
    await expect(selectors.events(page)).toContainText('Computer 4')
    await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible()
    await expect(page.locator('.computer-turn-controls')).toHaveCount(0)
  })

  test('Pause freezes computer actions and Resume continues the same game', async ({ game, page }) => {
    await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'slow'))
    await startHumanVsThreeComputers(page)
    await finishAliceTurn(game)

    const controls = await computerControls(page)
    await expect(controls.getByRole('status')).toContainText('Computer 2')
    await controls.getByRole('button', { name: 'Pause' }).click()
    await expect(controls.getByRole('button', { name: 'Resume' })).toHaveAttribute('aria-pressed', 'true')
    const pausedTurn = await selectors.turn(page).textContent()
    const pausedLog = await selectors.events(page).textContent()
    await page.waitForTimeout(1_200)
    await expect(selectors.turn(page)).toHaveText(pausedTurn!)
    await expect(selectors.events(page)).toHaveText(pausedLog!)
    await controls.getByRole('button', { name: 'Resume' }).click()
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 20_000 })
  })

  test('Skip to my turn resolves every remaining computer action immediately', async ({ game, page }) => {
    await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'slow'))
    await startHumanVsThreeComputers(page)
    await finishAliceTurn(game)

    const controls = await computerControls(page)
    await expect(controls.getByRole('status')).toContainText('Computer 2')
    await controls.getByRole('button', { name: 'Skip to my turn' }).click()
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 10_000 })
    await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible()
  })

  test('reload during a computer turn restores the saved game and resumes automation', async ({ game, page }) => {
    await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'slow'))
    await startHumanVsThreeComputers(page)
    await finishAliceTurn(game)

    await expect((await computerControls(page)).getByRole('status')).toContainText('Computer 2')
    await page.reload()
    await expect(page.getByRole('heading', { name: /Saved game found/i })).toBeVisible()
    await page.getByRole('button', { name: 'Resume game' }).click()
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 20_000 })
    await expect(selectors.events(page)).toContainText(/Computer 2|Computer 3|Computer 4/)
  })

  test('mobile action bar exposes speed, pause, resume and skip controls', async ({ game, page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'slow'))
    await startHumanVsThreeComputers(page)
    await finishAliceTurn(game)

    const controls = page.locator('.mobile-action-bar__computer')
    await expect(controls).toBeVisible()
    const speed = controls.getByRole('combobox', { name: 'Speed' })
    await expect(speed).toHaveValue('slow')
    await speed.selectOption('fast')
    await expect(speed).toHaveValue('fast')
    await controls.getByRole('button', { name: 'Pause' }).click()
    await expect(controls.getByRole('button', { name: 'Resume' })).toBeVisible()
    await controls.getByRole('button', { name: 'Resume' }).click()
    await controls.getByRole('button', { name: 'Skip to my turn' }).click()
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 10_000 })
  })

  test('computer controls are keyboard operable and axe-clean', async ({ game, page }) => {
    await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'slow'))
    await startHumanVsThreeComputers(page)
    await finishAliceTurn(game)

    const controls = await computerControls(page)
    const speed = controls.getByRole('combobox')
    const pause = controls.getByRole('button', { name: 'Pause' })
    await speed.focus()
    await page.keyboard.press('Tab')
    await expect(pause).toBeFocused()
    await expect(pause).toHaveCSS('outline-style', 'solid')
    await expect(pause).toHaveCSS('outline-width', '3px')
    await page.keyboard.press('Space')
    await expect(controls.getByRole('button', { name: 'Resume' })).toBeVisible()
    await page.keyboard.press('Space')
    await expect(controls.getByRole('button', { name: 'Pause' })).toBeVisible()

    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const selector = await controls.evaluate((element) =>
      element.classList.contains('computer-turn-controls')
        ? '.computer-turn-controls--desktop'
        : '.mobile-action-bar__computer',
    )
    const results = await page.evaluate(async (target) => {
      const axe = (window as Window & {
        axe: { run: (context: string) => Promise<{ violations: { id: string; impact: string | null; description: string }[] }> }
      }).axe
      return axe.run(target)
    }, selector)
    expect(results.violations).toEqual([])
  })
})
