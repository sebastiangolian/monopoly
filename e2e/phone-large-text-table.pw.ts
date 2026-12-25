import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

/** What stands on the table: inside it, below each other, and with its text whole. */
async function table(page: Page) {
  return page.evaluate(() => {
    const status = document.querySelector('.phone-status')!.getBoundingClientRect()
    const parts = ['.phone-status__head', '.phone-space-card', '.phone-status__roll', '.phone-status__event']
      .map((selector) => ({ selector, element: document.querySelector<HTMLElement>(selector)! }))
      .map(({ selector, element }) => ({ selector, element, box: element.getBoundingClientRect() }))
    return {
      outside: parts.filter(({ box }) => box.left < status.left - 1 || box.right > status.right + 1 || box.bottom > status.bottom + 1).map(({ selector }) => selector),
      overlapping: parts.filter(({ box }, index) => index > 0 && box.top < parts[index - 1].box.bottom - 1).map(({ selector }) => selector),
      cut: parts.filter(({ element }) => element.scrollHeight > element.clientHeight + 2 || element.scrollWidth > element.clientWidth + 2).map(({ selector }) => selector),
    }
  })
}

for (const viewport of [{ width: 280, height: 653 }, { width: 320, height: 640 }, { width: 360, height: 640 }, { width: 390, height: 740 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 3], opening: { seat: 0, total: 11 } } })

      test('the table keeps its parts whole with the text at 150%', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__player-name').nth(0).fill('Alex')
        await page.locator('.setup__start').click()
        const whole = { outside: [], overlapping: [], cut: [] }
        await expect.poll(() => table(page), 'the first turn').toEqual(whole)
        expect((await page.locator('.phone-status__roll').boundingBox())!.height, 'dice large enough to tap').toBeGreaterThanOrEqual(44)
        await page.screenshot({ path: `test-results/large-table-start-${viewport.width}-${locale}.png` })

        const next = page.locator('.mobile-action-bar__actions > button').first()
        await next.click()
        await page.getByRole('button', { name: { en: /^Buy/, pl: /^Kup/, es: /^Comprar/ }[locale] }).first().click()
        const amount = page.locator('.game-notification .money-transfer__amount')
        await expect(amount).toContainText('$60')
        expect(await amount.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), 'the whole amount').toBe(true)
        await page.screenshot({ path: `test-results/large-table-pay-${viewport.width}-${locale}.png` })
        await page.locator('.game-notification').click()
        await expect.poll(() => table(page), 'a street with an owner').toEqual(whole)
        await page.screenshot({ path: `test-results/large-table-owned-${viewport.width}-${locale}.png` })
      })
    })
  }
}
