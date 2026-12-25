import { test, expect } from './fixtures'
import { simulateComputerGame } from '../src/game/ai/simulation'
import { getHighlights } from '../src/game/highlights'
import { highlightTexts } from '../src/i18n/highlights'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

// A whole game, with the longest names that fit the form.
const names = ['Aleksandra Konstancj', 'Maksymilian Bartłomi', 'Zo', 'Wolfeschlegelsteinha']
const finished = simulateComputerGame(names, { seed: 7 }).state

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('the end of a game tells what stood out', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.evaluate((game) => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        localStorage.setItem('prepared', JSON.stringify({ ...save, game }))
      }, finished)
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      const list = page.locator('.panel__highlights')
      const expected = getHighlights(finished)
      expect(expected.length).toBeGreaterThanOrEqual(3)
      await expect(list.locator('dt')).toHaveText(expected.map(({ kind }) => highlightTexts[locale][kind].label))
      await expect(list.locator('dd').first()).toContainText(finished.players.find(({ id }) => id === finished.winnerId)!.name)
      await expect(list).not.toContainText('{')
      await list.scrollIntoViewIfNeeded()
      expect(await list.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__game-over'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/highlights-${width}.png` })
    })
  })
}
