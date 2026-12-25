import { test, expect } from './fixtures'

const names = { en: ['How to play', 'Close'], pl: ['Jak grać', 'Zamknij'], es: ['Cómo jugar', 'Cerrar'] } as const

for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })

    test('the help opens before and during a game and gives the focus back', async ({ game, page }) => {
      void game // installs the deterministic state before the app loads
      await page.goto('/')
      for (const [language, [open, close]] of Object.entries(names)) {
        await page.locator('.header__language select').selectOption(language)
        const button = page.getByRole('button', { name: open, exact: true })
        await button.click()
        const help = page.getByRole('dialog', { name: open })
        await expect(help).toBeInViewport({ ratio: 1 })
        await expect(help.getByRole('heading', { level: 3 })).toHaveCount(7)
        expect(await help.locator('.how-to-play__figure svg').evaluateAll((figures) => figures.filter((figure) => figure.getBoundingClientRect().width < 16).length), 'missing drawings').toBe(0)
        expect(await help.evaluate((element) => element.scrollWidth - element.clientWidth), `${language}: sideways scrolling`).toBeLessThanOrEqual(0)
        await help.getByRole('button', { name: close }).click()
        await expect(help).toHaveCount(0)
        await expect(button).toBeFocused()
      }
      await page.locator('.header__language select').selectOption('en')
      await page.locator('.setup__start').click()
      await page.locator('.header__settings-button').click()
      await page.getByRole('button', { name: 'How to play' }).click()
      await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible()
      await expect(page.locator('.header__settings-menu')).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name: 'How to play' })).toHaveCount(0)
      await expect(page.locator('.header__settings-button')).toBeFocused()
      await expect(page.locator('.board')).toBeVisible()
    })
  })
}
