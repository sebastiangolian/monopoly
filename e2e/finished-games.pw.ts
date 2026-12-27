import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { finishedGamesTexts } from '../src/i18n/finishedGames'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const primary = (page: Page) => page.locator('.mobile-action-bar__actions > button').first()

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // The last round of ten: both players pay Income Tax and end the turn.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { round: 10, dice: [1, 3, 1, 3], playerCash: [900, 1500] } })

      test('a finished game is listed once and can be cleared', async ({ game, page }) => {
        void game
        const t = finishedGamesTexts[locale]
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await expect(page.locator('.finished-games__open'), 'no count before the first game').toHaveText(t.title)
        await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        // The sticky Start button can lie on the choice on the smallest screen.
        await page.locator('input[name="game-length"][value="rounds"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('input[name="round-limit"][value="10"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('.setup__start').tap()
        for (let step = 0; step < 4; step++) await primary(page).tap()
        await expect(page.locator('.panel__game-over')).toBeVisible()
        await page.reload()
        await page.locator('.setup__start').first().tap()
        await page.locator('.panel__new-game').tap()

        const open = page.locator('.finished-games__open')
        await expect(open).toHaveText(t.open.replace('{count}', '1'))
        await expect(open, 'in view without scrolling').toBeInViewport({ ratio: 1 })
        expect(await page.locator('.setup__heading button').evaluateAll((buttons) => buttons.filter((button) => button.scrollWidth > button.clientWidth + 1 || button.getBoundingClientRect().right > innerWidth || button.getBoundingClientRect().height < 44).length)).toBe(0)
        const broken = await page.locator('.setup__heading button').evaluateAll((buttons) => buttons.flatMap((button) => {
          const text = button.firstChild!
          return Array.from(text.textContent!.matchAll(/\S+/g)).filter((word) => {
            const range = document.createRange()
            range.setStart(text, word.index)
            range.setEnd(text, word.index + word[0].length)
            return range.getClientRects().length > 1
          }).map((word) => word[0])
        }))
        expect(broken, 'words broken in the heading').toEqual([])
        await open.click()
        const dialog = page.getByRole('dialog', { name: t.title })
        await expect(dialog).toBeVisible()
        await expect(dialog.locator('.is-winner')).toContainText('Maksymilian')
        await expect(dialog.locator('.finished-games__list > li')).toHaveCount(1)
        await expect(dialog.locator('.finished-games__wins li')).toHaveText([`Maksymilian ${t.record.replace('{wins}', '1').replace('{games}', '1')}`, `Aleksandra ${t.record.replace('{wins}', '0').replace('{games}', '1')}`])
        expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth && element.getBoundingClientRect().right <= innerWidth)).toBe(true)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.finished-games'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/finished-games-${viewport.width}-${locale}.png` })

        await page.keyboard.press('Escape')
        await expect(open).toBeFocused()
        await open.click()
        const clear = dialog.locator('.finished-games__clear')
        // A double tap asks, but does not answer.
        await clear.dblclick()
        await expect(clear).toHaveText(t.confirmClear)
        await page.waitForTimeout(600)
        await clear.click()
        await expect(open).toHaveText(t.title)
        await expect(open).toBeFocused()
        await page.reload()
        await expect(open).toHaveText(t.title)
        await open.click()
        await expect(dialog).toContainText(t.none)
      })
    })
  }
}

test.describe('text at 150%', () => {
  for (const width of [280, 320, 360]) {
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 653 }, hasTouch: true, isMobile: true })

      test('names stay whole and the heading keeps its buttons', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.addInitScript(() => {
          localStorage.setItem('monopoly-language', 'es')
          const player = (name: string, seat: number, netWorth: number, bankrupt: boolean) => ({ name, seat, computer: false, netWorth, bankrupt })
          localStorage.setItem('monopoly-finished-games', JSON.stringify(Array.from({ length: 30 }, (_, index) => ({
            key: `game ${index}`, finishedAt: 1_798_000_000_000 - index, editionId: 'usa', rounds: 42,
            players: [player('Aleksandra', 0, 12_345, false), player('Bob', 1, 0, true)],
          }))))
        })
        await page.goto('/')
        const inside = (selector: string) => page.locator(selector).evaluateAll((elements) => elements.every((element) => {
          const box = element.getBoundingClientRect()
          return box.left >= 0 && box.right <= innerWidth && element.scrollWidth <= element.clientWidth + 1
        }))
        expect(await inside('.setup__heading button')).toBe(true)
        await page.locator('.finished-games__open').click()
        expect(await inside('.finished-games button')).toBe(true)
        await page.screenshot({ path: `test-results/finished-games-large-${width}.png` })
        const lines = await page.locator('.finished-games__list > li').first().locator('.finished-games__name').evaluateAll((names) => names.map((name) => {
          const range = document.createRange()
          range.selectNodeContents(name)
          return range.getClientRects().length
        }))
        expect(lines).toEqual([1, 1])
      })
    })
  }
})
