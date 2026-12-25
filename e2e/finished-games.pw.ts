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
        expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth && element.getBoundingClientRect().right <= innerWidth)).toBe(true)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.finished-games'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/finished-games-${viewport.width}-${locale}.png` })

        await page.keyboard.press('Escape')
        await expect(open).toBeFocused()
        await open.click()
        const clear = dialog.locator('.finished-games__clear')
        await clear.click()
        await expect(clear).toHaveText(t.confirmClear)
        await clear.click()
        await expect(open).toHaveText(t.title)
        await page.reload()
        await expect(open).toHaveText(t.title)
        await open.click()
        await expect(dialog).toContainText(t.none)
      })
    })
  }
}
