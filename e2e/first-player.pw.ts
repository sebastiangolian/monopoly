import { test, expect } from './fixtures'

const words = {
  en: 'Maksymilian starts with the highest roll, 11.',
  pl: 'Zaczyna Maksymilian: najwyższy rzut, 11.',
  es: 'Empieza Maksymilian: la tirada más alta, 11.',
} as const

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // Income Tax for both; the second seat won the roll for the first turn.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3, 1, 3], opening: { seat: 1, total: 11 } } })

      test('the highest roll starts, and every round starts there', async ({ game, page }) => {
        void game
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        await page.locator('input[name="game-length"][value="rounds"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('input[name="round-limit"][value="10"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('.setup__start').tap()

        const line = page.locator('.phone-status__event')
        await expect(line).toHaveText(words[locale])
        expect(await line.evaluate((element) => element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1), 'nothing is cut').toBe(true)
        await page.screenshot({ path: `test-results/first-player-${viewport.width}-${locale}.png` })
        const turn = page.locator('.phone-status__turn')
        const round = page.locator('.phone-status__round')
        const act = page.locator('.mobile-action-bar__actions > button').first()
        await expect(turn).toHaveText('Maksymilian')
        const first = await round.innerText()
        await act.tap()
        await act.tap()
        await expect(turn).toHaveText('Aleksandra')
        await expect(round, 'Aleksandra still plays the first round').toHaveText(first)
        await act.tap()
        await act.tap()
        await expect(turn).toHaveText('Maksymilian')
        await expect(round).toHaveText(first.replace('1', '2'))
      })
    })
  }
}
