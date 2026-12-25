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

test.describe('changing a chosen board', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })
  const t = ownBoardTexts.en

  for (const storage of ['works', 'is full'] as const) {
    test(`keeps the names and the focus when the storage ${storage}`, async ({ page }) => {
      if (storage === 'is full') await page.addInitScript(() => {
        const store = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
          if (key === 'monopoly-own-board') throw new DOMException('full', 'QuotaExceededError')
          store.call(this, key, value)
        }
      })
      await page.goto('/')
      await page.locator('input[name="board-edition"][value="own"]').click()
      const form = page.locator('.own-board')
      const fields = form.locator('.own-board__group input')
      await fields.nth(0).fill('El constructor')
      await fields.nth(1).fill('Skarżysko-Kamienna')
      await form.getByRole('button', { name: t.save }).click()
      const edit = page.getByRole('button', { name: t.edit })

      // A changed board, saved: the form is gone for good and the focus is where it was.
      await edit.click()
      await expect(fields.nth(0)).toHaveValue('El constructor')
      await fields.nth(2).fill('Third')
      await form.getByRole('button', { name: t.save }).click()
      await expect(form).toHaveCount(0)
      await expect(edit).toBeFocused()

      // Closed without "Save": the new names are on the board all the same.
      await edit.click()
      await fields.nth(3).fill('Fourth')
      await form.getByRole('button', { name: 'Close' }).click()
      await expect(edit).toBeFocused()
      await page.locator('.setup__start').click()
      const label = (index: number) => page.locator('.board > .space').nth(index)
      await expect(label(1)).toHaveAttribute('aria-label', /El constructor/)
      await expect(label(3)).toHaveAttribute('aria-label', /Skarżysko-Kamienna/)
      await expect(label(6)).toHaveAttribute('aria-label', /Third/)
      await expect(label(8)).toHaveAttribute('aria-label', /Fourth/)
    })
  }
})

test.describe('odd names on the board', () => {
  for (const [width, height] of [[320, 568], [390, 740], [844, 390], [1280, 800]] as const) {
    test(`stay inside their spaces at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      const names = ['Bielsko-Biała', 'Skarżysko-Kamienna', 'Przyczółkowa(szkoła)', 'ul.Marszałkowska.123', 'Golędzinów-Północ', '北京市朝阳区建国路八十八号', 'Wawrzyszewska MAMMA', 'Kino / Teatr', 'Dom | Ogród', 'Konstantynopolitańcz']
      // The names stand once at the bottom and once at the sides.
      const texts = ['Odd', ...Array.from({ length: 28 }, (_, place) => names[place % 10] && `${names[place % 10]}`.slice(0, 19) + ['', '1', '2'][Math.floor(place / 10)])]
      await page.addInitScript((id) => localStorage.setItem('monopoly-last-setup', JSON.stringify({ names: ['Ann', 'Bob'], controllers: ['human', 'human'], difficulties: [null, null], pieces: [0, 1], count: 2, editionId: id, roundLimit: null, houseRules: [] })), `own:usa:${JSON.stringify(texts)}`)
      await page.goto('/')
      await expect(page.locator('.setup__own-board')).toContainText('Odd')
      await page.locator('.setup__start').click()
      const out = await page.locator('.board > .space .space__name-phone').evaluateAll((labels) => labels.flatMap((label) => {
        const range = document.createRange()
        range.selectNodeContents(label)
        // The height of the lines, not of the letters: some fonts have much empty room above and below them.
        const [text, lines, space] = [range, label.closest('.space__name')!, label.closest('.space')!].map((part) => part.getBoundingClientRect())
        const over = Math.max(space.left - text.left, text.right - space.right, space.top - lines.top, lines.bottom - space.bottom)
        const size = parseFloat(getComputedStyle(label).fontSize)
        return over > 1 ? [`${label.textContent} ${Math.round(over)}px at ${size}`] : []
      }))
      await page.screenshot({ path: `test-results/own-board-odd-${width}.png` })
      expect(out).toEqual([])
    })
  }
})
