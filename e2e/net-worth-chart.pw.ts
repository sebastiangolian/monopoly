import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { netWorthChartTexts } from '../src/i18n/netWorthChart'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const primary = (page: Page) => page.locator('.mobile-action-bar__actions > button').first()

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // The last two rounds of ten: Income Tax for both players, then Just Visiting.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { round: 9, dice: [1, 3, 1, 3, 1, 5, 1, 5], playerCash: [900, 1500] } })

      test('the net worth of every round is shown after the game', async ({ game, page }) => {
        void game
        const t = netWorthChartTexts[locale]
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        // The sticky Start button can lie on the choice on the smallest screen.
        await page.locator('input[name="game-length"][value="rounds"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('input[name="round-limit"][value="10"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('.setup__start').tap()
        for (let step = 0; step < 8; step++) await primary(page).tap()

        const chart = page.locator('.net-worth-chart')
        await chart.scrollIntoViewIfNeeded()
        await expect(chart.locator('.net-worth-chart__line')).toHaveCount(2)
        await expect(chart.locator('strong')).toHaveText(t.end)
        const amounts = async () => (await chart.locator('li').allInnerTexts()).map((text) => Number(text.replace(/^.*\n/s, '').replace(/\D/g, '')))
        const end = await amounts()
        expect(end[1] - end[0], 'both paid the same tax').toBe(600)

        // The thumb runs exactly under the lines, and nothing leaves the panel.
        const plot = (await chart.locator('.net-worth-chart__plot > svg').boundingBox())!
        const slider = chart.getByRole('slider', { name: t.title })
        const track = (await slider.boundingBox())!
        expect(track.x).toBeCloseTo(plot.x - 8, 0)
        expect(track.width).toBeCloseTo(plot.width + 16, 0)
        expect(track.y).toBeGreaterThanOrEqual(plot.y + plot.height - 1)
        expect(track.height).toBeGreaterThanOrEqual(44)
        expect(await chart.evaluate((element) => element.scrollWidth <= element.clientWidth && element.getBoundingClientRect().right <= innerWidth)).toBe(true)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.net-worth-chart'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/net-worth-chart-${viewport.width}-${locale}.png` })

        await slider.focus()
        await page.keyboard.press('ArrowLeft')
        await expect(chart.locator('strong')).toHaveText(t.round.replace('{round}', '1'))
        await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${t.round.replace('{round}', '1')}: `))
        await page.keyboard.press('Home')
        await expect(chart.locator('strong')).toHaveText(t.start)
        expect((await amounts())[1], 'before the tax').toBeGreaterThan(end[1])
        expect(await page.evaluate(() => scrollX)).toBe(0)
      })
    })
  }
}
