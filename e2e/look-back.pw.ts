import { test, expect } from './fixtures'
import { simulateComputerGame } from '../src/game/ai/simulation'
import { finishedGamesTexts } from '../src/i18n/finishedGames'
import { highlightTexts } from '../src/i18n/highlights'
import { netWorthChartTexts } from '../src/i18n/netWorthChart'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const finished = simulateComputerGame(['Aleksandra Konstancj', 'Maksymilian Bartłomi', 'Zo', 'Wolfeschlegelsteinha'], { seed: 7 }).state

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = finishedGamesTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('the course of a finished game can be seen again', async ({ page, browserName }) => {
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
      await page.locator('.panel__new-game').click()
      await page.locator('.finished-games__open').click()
      const dialog = page.getByRole('dialog', { name: t.title })
      const story = dialog.locator('.finished-games__story')
      await expect(story).toHaveCount(1)
      await expect(dialog.locator('.net-worth-chart'), 'the chart is drawn when it is asked for').toHaveCount(0)
      await story.locator('summary').click()
      await expect(story.locator('dt').first()).toHaveText(highlightTexts[locale].leader.label)
      const chart = story.locator('.net-worth-chart')
      await expect(chart.locator('h4')).toHaveText(netWorthChartTexts[locale].title)
      await expect(chart.locator('.net-worth-chart__round li')).toHaveCount(4)
      expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      expect(await chart.evaluate((element) => element.getBoundingClientRect().right <= element.closest('li')!.getBoundingClientRect().right)).toBe(true)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.finished-games'))).violations.map(({ id }) => id)).toEqual([])
      await story.locator('dl').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `test-results/story-${width}.png` })
      await chart.scrollIntoViewIfNeeded()
      await page.screenshot({ path: `test-results/story-chart-${width}.png` })
      // The lines have most of the width, and nothing that scrolls lies over the heading.
      expect(await chart.evaluate((element) => element.querySelector('svg')!.getBoundingClientRect().width / element.getBoundingClientRect().width)).toBeGreaterThan(0.6)
      expect(await dialog.evaluate((element) => {
        const header = element.querySelector('header')!
        const box = header.getBoundingClientRect()
        const covered: string[] = []
        for (let top = 0; top <= element.scrollHeight; top += 7) {
          element.scrollTop = top
          for (const x of [0.04, 0.08, 0.12, 0.16]) for (const y of [0.3, 0.7]) {
            const found = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)
            if (found && !header.contains(found)) covered.push(found.outerHTML.slice(0, 60))
          }
        }
        return [...new Set(covered)]
      })).toEqual([])
    })
  })
}
