import { test, expect } from './fixtures'
import { appError } from '../src/i18n/appError'

// The screen after an unexpected error speaks the language of the game and keeps the save.

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const language of ['en', 'pl', 'es'] as const) {
    test(`explains the failure at ${viewport.width}x${viewport.height} (${language})`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.addInitScript((value) => {
        localStorage.setItem('monopoly-language', value)
        Object.defineProperty(window, 'matchMedia', { value: () => { throw new Error('test failure') } })
      }, language)
      await page.goto('/')
      const t = appError[language]
      await expect(page.getByRole('heading', { name: t.title })).toBeVisible()
      await page.getByRole('button', { name: t.restore }).click()
      await expect(page.getByRole('status')).toHaveText(t.noSave)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const cut = await page.locator('.app-error button').evaluateAll((buttons) => buttons.filter((button) => button.scrollWidth > button.clientWidth + 1 || button.getBoundingClientRect().height < 44).length)
      expect(cut, 'buttons cut or too low').toBe(0)
    })
  }
}
