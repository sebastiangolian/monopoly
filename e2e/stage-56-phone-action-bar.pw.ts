import { test, expect } from './fixtures'

// Stage 56: the phone action bar has one primary action in the primary style, the dice appear
// once (in the board centre), and Restart is in the Settings menu instead of the Game tab.

const locales = [
  { code: 'en', settings: 'Settings', restart: 'New game' },
  { code: 'pl', settings: 'Ustawienia', restart: 'Nowa gra' },
  { code: 'es', settings: 'Ajustes', restart: 'Nueva partida' },
] as const
const editions = ['usa', 'europe', 'poland'] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

test.describe('390x844 phone action bar', () => {
  test.use({ viewport: { width: 390, height: 844 }, e2eConfig: { dice: Array.from({ length: 40 }, (_, index) => (index % 2 === 0 ? 1 : 3)) } })

  test('shows the player, the dice once and one primary button; Restart only in Settings', async ({ game, page }) => {
    void game // installs the deterministic dice before the app loads
    for (const locale of locales) {
      for (const edition of editions) {
        const label = `${locale.code}/${edition}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        const names = page.locator('form.setup input[type="text"]')
        await names.nth(0).fill('Anna')
        await names.nth(1).fill('Bartek')
        await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

        const bar = page.locator('.mobile-action-bar')
        await expect(bar).toBeVisible()
        await expect(bar.locator('.mobile-action-bar__status'), `${label}: current player`).toContainText('Anna')

        // Roll (1 + 3 lands on Income Tax: no decision), then the bar offers End turn.
        await bar.locator('.mobile-action-bar__actions > button').first().click()
        await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
        await page.mouse.move(0, 0) // measure the resting style, not hover
        await page.waitForTimeout(250) // let the 140 ms colour transition finish
        const summary = await page.evaluate(() => {
          const visible = (element: Element) => {
            const box = element.getBoundingClientRect()
            return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden'
          }
          const dice = Array.from(document.querySelectorAll('[aria-label^="Dice"], [aria-label^="Kości"], [aria-label^="Dados"], .dice'))
            .filter(visible).map((element) => element.closest('.phone-status') ? 'board centre' : element.className || element.getAttribute('aria-label'))
          const buttons = Array.from(document.querySelectorAll('.mobile-action-bar__actions > button')).filter(visible)
          const primary = buttons.filter((button) => !button.classList.contains('mobile-action-bar__secondary'))
          const probe = document.createElement('span')
          probe.style.color = 'var(--color-primary)'
          document.body.append(probe)
          const primaryColour = getComputedStyle(probe).color
          probe.remove()
          return {
            dice: [...new Set(dice)],
            primary: primary.map((button) => ({ text: button.textContent, background: getComputedStyle(button).backgroundColor })),
            primaryColour,
          }
        })
        expect(summary.dice, `${label}: dice shown in ${JSON.stringify(summary.dice)}`).toEqual(['board centre'])
        expect(summary.primary, `${label}: primary buttons ${JSON.stringify(summary)}`).toHaveLength(1)
        expect(summary.primary[0].background, `${label}: primary style ${JSON.stringify(summary)}`).toBe(summary.primaryColour)

        await expect(page.getByRole('button', { name: locale.restart, exact: true }), `${label}: Restart visible in the Game tab`).toBeHidden()
        await page.getByRole('button', { name: locale.settings }).click()
        await expect(page.getByRole('button', { name: locale.restart, exact: true }), `${label}: Restart in Settings`).toBeVisible()
        await page.keyboard.press('Escape')
      }
    }
  })
})

test('Restart from Settings asks for confirmation and Cancel keeps the game', async ({ game, page }) => {
  await game.startGame()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'New game' }).click()
  const confirmation = page.getByRole('alertdialog', { name: 'Start a new game?' })
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(page.locator('.board')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused()

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Delete this game' }).click()
  await expect(page.locator('form.setup')).toBeVisible()
})
