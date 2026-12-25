import { test, expect } from './fixtures'
import { playerOrderTexts } from '../src/i18n/playerOrder'
import { interpolate } from '../src/i18n/ui'

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 16, 'es', 'dark'], [390, 740, 24, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('players change places and anybody can leave', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      const t = playerOrderTexts[locale]
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      // Two players have no order to speak of.
      await expect(page.locator('.setup__player-order')).toHaveCount(0)
      for (let seat = 2; seat < 5; seat++) await page.locator('.setup__add-player').click()
      const names = page.locator('.setup__player-name')
      const values = () => names.evaluateAll((all) => all.map((name) => (name as HTMLInputElement).value))
      const numbered = await names.nth(4).inputValue()
      for (const [seat, name] of ['Aleksandra', 'Bartłomiej', 'Celina', 'Dorota'].entries()) await names.nth(seat).fill(name)
      await page.locator('input[name="player-controller-2"][value="computer"]').check()
      await names.nth(2).fill('Celina')
      await page.locator('.setup__difficulty select').selectOption('hard')

      await page.locator('.setup__player-order').click()
      const dialog = page.locator('dialog.player-order')
      const act = (text: string, player: string) => dialog.getByRole('button', { name: interpolate(text, { player }), exact: true })
      await page.screenshot({ path: `test-results/order-${width}-${textSize}.png` })
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect(await page.evaluate(async () => (await (window as unknown as { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }).axe.run('dialog.player-order')).violations.map(({ id }) => id))).toEqual([])
      expect(await dialog.evaluate((element) => ({ wide: element.scrollWidth > element.clientWidth, small: Array.from(element.querySelectorAll('li button')).filter((button) => button.getBoundingClientRect().width < 44 || button.getBoundingClientRect().height < 44).length }))).toEqual({ wide: false, small: 0 })

      // "Jugador 4" and "Jugador 5" differ at the end.
      expect(await dialog.locator('.player-order__name').last().evaluate((name) => name.scrollWidth <= name.clientWidth + 1 && name.scrollHeight <= name.clientHeight + 1), 'the whole default name').toBe(true)
      // The computer Celina goes to the top; the focus goes along, so the keyboard needs one key.
      await act(t.earlier, 'Celina').focus()
      await page.keyboard.press('Enter')
      await expect(act(t.earlier, 'Celina')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(act(t.later, 'Celina')).toBeFocused()
      await expect(act(t.earlier, 'Celina')).toBeDisabled()
      await expect(dialog.getByRole('status')).toHaveText(interpolate(t.place, { player: 'Celina', place: 1 }))
      await act(t.remove, 'Bartłomiej').click()
      await expect(dialog.getByRole('status')).toHaveText(interpolate(t.removed, { player: 'Bartłomiej' }))
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('.setup__player-order')).toBeFocused()

      expect(await values()).toEqual(['Celina', 'Aleksandra', 'Dorota', numbered.replace('5', '4')])
      await expect(page.locator('input[name="player-controller-0"][value="computer"]')).toBeChecked()
      await expect(page.locator('.setup__difficulty select')).toHaveValue('hard')
      // Whoever left by mistake comes back with the next free seat.
      await page.locator('.setup__add-player').click()
      expect((await values()).at(-1)).toBe('Bartłomiej')

      // The game starts in this order, everybody with their own piece.
      await page.locator('.setup__start').click()
      await expect(page.locator('.player-hud__card')).toHaveCount(5)
      const players = await page.evaluate(() => (JSON.parse(localStorage.getItem('monopoly.game.save')!) as { game: { players: Array<{ name: string; piece: number; controller: string; difficulty: string | null }> } }).game.players)
      expect(players.map(({ name }) => name)).toEqual(['Celina', 'Aleksandra', 'Dorota', numbered.replace('5', '4'), 'Bartłomiej'])
      expect(players.map(({ piece }) => piece)).toEqual([2, 0, 3, 4, 1])
      expect(players[0]).toMatchObject({ controller: 'computer', difficulty: 'hard' })
    })
  })
}
