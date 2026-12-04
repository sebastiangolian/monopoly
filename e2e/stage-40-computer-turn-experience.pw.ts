import { test, expect } from './fixtures'

const phone = { width: 390, height: 844 }
const deterministicDice = Array.from({ length: 80 }, (_, index) => index % 2 === 0 ? 1 : 2)

async function startHumanAgainstThreeComputers(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.getByLabel('Players').selectOption('4')
  for (const index of [1, 2, 3]) {
    await page.locator(`input[name="player-controller-${index}"][value="computer"]`).check()
  }
  await page.getByLabel('Player 1 name').fill('Alice')
  await page.getByLabel('Player 2 name').fill('CPU One')
  await page.getByLabel('Player 3 name').fill('CPU Two')
  await page.getByLabel('Player 4 name').fill('CPU Three')
  await page.getByRole('button', { name: 'Start game' }).click()
  await page.getByLabel('Computer turn speed').selectOption('fast')
}

async function handOverToComputers(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: /roll dice/i }).first().click()
  const buyOrPass = page.getByRole('button', { name: 'Pass', exact: true })
  if (await buyOrPass.isVisible().catch(() => false)) await buyOrPass.click()
  await page.getByRole('button', { name: 'End turn', exact: true }).first().click()
}

async function expectHumanTurn(page: import('@playwright/test').Page) {
  await expect(page.locator('.panel__players li.is-current strong')).toHaveText('Alice', { timeout: 30_000 })
}

test.describe('Stage 40 computer turn experience', () => {
  test('Fast runs a human-versus-three-computers round without further interaction', async ({ page, game }) => {
    await page.addInitScript((dice) => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false, enumerable: false, writable: false, value: { dice },
      })
    }, deterministicDice)
    await startHumanAgainstThreeComputers(page)
    await handOverToComputers(page)

    await expect(page.getByText(/Computer (CPU One|CPU Two|CPU Three) is thinking/)).toBeVisible()
    await expectHumanTurn(page)
    await expect(page.locator('.panel__players li')).toHaveCount(4)
  })

  test('Pause prevents computer actions and Resume continues the round', async ({ page }) => {
    await page.addInitScript((dice) => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false, enumerable: false, writable: false, value: { dice },
      })
    }, deterministicDice)
    await startHumanAgainstThreeComputers(page)
    await page.getByRole('button', { name: 'Pause' }).click()
    await handOverToComputers(page)

    const currentPlayer = page.locator('.panel__players li.is-current strong')
    await expect(currentPlayer).toHaveText('CPU One')
    await page.waitForTimeout(600)
    await expect(currentPlayer).toHaveText('CPU One')
    await page.getByRole('button', { name: 'Resume' }).click()
    await expectHumanTurn(page)
  })

  test('reload restores the pending computer turn and its pause preference', async ({ page }) => {
    await page.addInitScript((dice) => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false, enumerable: false, writable: false, value: { dice },
      })
    }, deterministicDice)
    await startHumanAgainstThreeComputers(page)
    await page.getByRole('button', { name: 'Pause' }).click()
    await handOverToComputers(page)
    await expect(page.locator('.panel__players li.is-current strong')).toHaveText('CPU One')
    await page.reload()

    await page.getByRole('button', { name: /resume game/i }).click()
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible()
    await expect(page.locator('.panel__players li.is-current strong')).toHaveText('CPU One')
    await page.waitForTimeout(500)
    await expect(page.locator('.panel__players li.is-current strong')).toHaveText('CPU One')
    await page.getByRole('button', { name: 'Resume' }).click()
    await expectHumanTurn(page)
  })

  test('Skip to my turn resolves the remaining computer turns immediately', async ({ page }) => {
    await page.addInitScript((dice) => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false, enumerable: false, writable: false, value: { dice },
      })
    }, deterministicDice)
    await startHumanAgainstThreeComputers(page)
    await handOverToComputers(page)
    await page.getByRole('button', { name: 'Skip to my turn' }).click()
    await expectHumanTurn(page)
    await expect(page.locator('.panel__players li')).toHaveCount(4)
  })

  test('mobile action bar and keyboard-operable tabs remain accessible', async ({ page }) => {
    await page.setViewportSize(phone)
    await page.goto('/')
    await page.getByLabel('Players').selectOption('4')
    for (const index of [1, 2, 3]) {
      await page.locator(`input[name="player-controller-${index}"][value="computer"]`).check()
    }
    await page.getByRole('button', { name: 'Start game' }).click()

    await expect(page.locator('.mobile-action-bar')).toBeVisible()
    await expect(page.locator('.mobile-action-bar__actions').getByRole('button', { name: /roll dice/i })).toBeVisible()
    const gameTab = page.getByRole('tab', { name: 'Game', exact: true })
    await gameTab.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: 'Players', exact: true })).toBeFocused()
    await expect(page.getByRole('tab', { name: 'Players', exact: true })).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('End')
    await expect(page.getByRole('tab', { name: 'Log', exact: true })).toBeFocused()
    await page.keyboard.press('Home')
    await expect(gameTab).toBeFocused()
  })

  test('computer controls and game board have no axe WCAG A/AA violations', async ({ page }) => {
    await startHumanAgainstThreeComputers(page)
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const results = await page.evaluate(async () => {
      const axe = (window as Window & { axe: { run: (context: Element, options: object) => Promise<{ violations: { id: string; impact: string; help: string }[] }> } }).axe
      return axe.run(document.body, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    })
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
  })
})
