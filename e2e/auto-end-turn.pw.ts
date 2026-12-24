import { test, expect } from './fixtures'

// Optional: a turn ends by itself two seconds after the last move, unless the player touches the screen.

const locales = [
  { code: 'en', settings: 'Settings', option: 'End turns automatically' },
  { code: 'pl', settings: 'Ustawienia', option: 'Kończ tury automatycznie' },
  { code: 'es', settings: 'Ajustes', option: 'Terminar turnos automáticamente' },
] as const

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 664 }]) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale.code}`, () => {
      // Every roll is 1 + 3: the players land on GO, then on Income Tax, and have nothing to decide.
      test.use({ viewport, e2eConfig: { playerPositions: [36, 36], dice: Array.from({ length: 12 }, (_, index) => (index % 2 ? 3 : 1)) } })

      test('is off by default, ends the turn when chosen and stops at a touch', async ({ game, page }) => {
        void game // installs the deterministic dice before the app loads
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
        await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
        const action = page.locator('.board-center-actions__buttons button, .mobile-action-bar__actions > button').filter({ visible: true }).first()
        const current = page.locator(':is(.panel__cash-list, .player-hud) li[aria-current="true"]').filter({ visible: true })

        await action.click()
        await page.waitForTimeout(2_600)
        await expect(current, 'off by default: still the first player').toContainText('1')
        await expect(page.locator(':is(.panel__cash-list, .player-hud) li').filter({ visible: true }).first()).toHaveAttribute('aria-current', 'true')

        await page.getByRole('button', { name: locale.settings }).click()
        await page.getByLabel(locale.option).check()
        await page.keyboard.press('Escape')
        await action.click()

        // The second player's turn passes by itself.
        const rows = page.locator(':is(.panel__cash-list, .player-hud) li').filter({ visible: true })
        await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true')
        await action.click()
        await expect(rows.nth(0), 'the turn ended by itself').toHaveAttribute('aria-current', 'true', { timeout: 4_000 })

        // A touch keeps the turn.
        await action.click()
        await page.mouse.click(viewport.width / 2, viewport.height / 2)
        await page.waitForTimeout(2_600)
        await expect(rows.nth(0), 'a touch keeps the turn').toHaveAttribute('aria-current', 'true')

        await page.reload()
        await page.locator('.setup__start').click()
        await page.getByRole('button', { name: locale.settings }).click()
        await expect(page.getByLabel(locale.option), 'remembered on this device').toBeChecked()
      })
    })
  }
}
