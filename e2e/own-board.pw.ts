import { test, expect } from './fixtures'
import { ownBoardTexts } from '../src/i18n/ownBoard'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [360, 640, 16, 'pl', 'dark'], [280, 653, 24, 'es', 'light'], [844, 390, 16, 'en', 'light'], [1280, 800, 16, 'en', 'dark']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = ownBoardTexts[locale]
    // Ann takes a card that sends her to Boardwalk, the last street.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [3, 4], cardOrder: { chance: [12, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15] } } })

    test('the player names the streets and plays on that board', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      const card = page.locator('input[name="board-edition"][value="own"]')
      await card.click()
      const form = page.locator('.own-board')
      const fields = form.locator('.own-board__group input')
      await expect(fields).toHaveCount(28)
      expect(await form.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)

      // "Next" on the keyboard goes to the next name and starts nothing.
      await fields.nth(0).fill('Rynek')
      await fields.nth(0).press('Enter')
      await expect(fields.nth(1)).toBeFocused()
      await fields.nth(21).fill('rynek')
      await form.getByRole('button', { name: t.save }).click()
      await expect(fields.nth(0)).toBeFocused()
      await expect(form.getByText(t.repeated)).toHaveCount(2)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.own-board'))).violations.map(({ id }) => id)).toEqual([])

      // Closing the form loses nothing that was typed.
      await fields.nth(21).fill('Aleja Niepodległości')
      await form.locator('.how-to-play__header button').click()
      await expect(form).toHaveCount(0)
      await card.click()
      const chosen = page.locator('.setup__own-board')
      await expect(chosen).toContainText(t.defaultName)
      await chosen.getByRole('button', { name: t.edit }).click()
      await expect(fields.nth(21)).toHaveValue('Aleja Niepodległości')
      await form.locator('.own-board__name input').fill('Podwórko')
      await form.getByRole('button', { name: t.save }).click()
      await expect(chosen).toContainText('Podwórko')
      await expect(page.locator('.setup')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
      expect(await page.locator('.setup__edition strong').evaluateAll((names) => names.filter((name) => name.scrollWidth > name.clientWidth + 1).length)).toBe(0)
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.setup'))).violations.map(({ id }) => id)).toEqual([])

      await page.locator('.setup__start').click()
      await expect(page.locator('.board > .space').nth(39)).toHaveAttribute('aria-label', /Aleja Niepodległości/)
      await page.locator('.mobile-action-bar__actions > button').first().click()
      await expect(page.getByText(/Aleja Niepodległości/).first()).toBeAttached()

      // The saved game and the next new game know the board.
      await page.reload()
      await expect(page.locator('.setup--saved')).toContainText('Podwórko')
      await page.locator('.setup--saved button').last().click()
      await expect(card).toBeChecked()
      await expect(chosen).toContainText('Podwórko')
    })
  })
}
