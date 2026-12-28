import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Stage 53: Keep screen awake moves from above the board into the header's Settings menu.

const locales = [
  { code: 'en', settings: 'Settings', keepAwake: 'Keep screen awake during game' },
  { code: 'pl', settings: 'Ustawienia', keepAwake: 'Nie wygaszaj ekranu podczas gry' },
  { code: 'es', settings: 'Ajustes', keepAwake: 'Mantener la pantalla activa durante la partida' },
] as const
const editions = ['usa', 'europe', 'poland'] as const

async function stubWakeLock(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: async () => ({ released: false, addEventListener: () => {}, release: async () => {} }) },
    })
  })
}

async function startGame(page: Page, locale: string, edition: string) {
  await page.goto('/')
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  const names = page.locator('form.setup input[type="text"]')
  await names.nth(0).fill('Anna')
  await names.nth(1).fill('Bartek')
  await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
  await expect(page.locator('.board')).toBeVisible()
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}x${viewport.height}: no wake-lock control above the board; reachable from Settings`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await stubWakeLock(page)
    await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
    for (const locale of locales) {
      for (const edition of editions) {
        const label = `${viewport.width} ${locale.code}/${edition}`
        await startGame(page, locale.code, edition)
        const preference = page.getByRole('checkbox', { name: locale.keepAwake, includeHidden: true })
        await expect(preference, `${label}: wake-lock control visible before opening Settings`).toBeHidden()
        const boardTop = (await page.locator('.board-viewport').boundingBox())!.y
        const mainTop = (await page.locator('.app__main').boundingBox())!.y
        // Only the board (and its zoom controls) sits between the header and the board.
        expect(boardTop - mainTop, `${label}: ${boardTop - mainTop}px between the header and the board`).toBeLessThan(80)

        // Tap 1: Settings. Tap 2: the preference.
        await page.getByRole('button', { name: locale.settings }).click()
        await expect(preference, `${label}: preference in Settings`).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(preference, `${label}: Escape closes Settings`).toBeHidden()
        await expect(page.getByRole('button', { name: locale.settings })).toBeFocused()
      }
    }
  })
}

test('the wake-lock preference keeps its value after reload', async ({ page }) => {
  await stubWakeLock(page)
  await startGame(page, 'en', 'usa')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('checkbox', { name: 'Keep screen awake during game', includeHidden: true }).check()
  await page.mouse.click(5, 5) // outside the menu
  await expect(page.getByRole('checkbox', { name: 'Keep screen awake during game', includeHidden: true })).toBeHidden()

  await page.reload()
  await page.getByRole('button', { name: 'Resume game' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('checkbox', { name: 'Keep screen awake during game', includeHidden: true })).toBeChecked()
})
