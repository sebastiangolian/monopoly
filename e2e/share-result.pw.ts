import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { shareResultTexts } from '../src/i18n/shareResult'

type ShareWindow = { shared?: ShareData[]; closeSheet?: boolean; clipboard?: string }

async function finish(page: Page, locale: string, share: boolean) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(([value, canShare]) => {
    localStorage.setItem('monopoly-language', value as string)
    const state = window as unknown as ShareWindow
    state.shared = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: canShare ? async (data: ShareData) => {
      if (state.closeSheet) throw new DOMException('closed', 'AbortError')
      state.shared!.push(data)
    } : undefined })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { state.clipboard = text } } })
  }, [locale, share] as const)
  await page.goto('/')
  await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
  await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
  await page.locator('input[name="game-length"][value="rounds"]').evaluate((input: HTMLInputElement) => input.click())
  await page.locator('input[name="round-limit"][value="10"]').evaluate((input: HTMLInputElement) => input.click())
  await page.locator('.setup__start').click()
  for (let step = 0; step < 4; step++) await page.locator('.mobile-action-bar__actions > button').filter({ visible: true }).first().click()
  await expect(page.locator('.panel__game-over')).toBeVisible()
}

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // The last round of ten: both players pay Income Tax and end the turn.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { round: 10, dice: [1, 3, 1, 3], playerCash: [900, 1500] } })

      test('a phone shares the result as a message', async ({ game, page }) => {
        void game
        await finish(page, locale, true)
        const button = page.getByRole('button', { name: shareResultTexts[locale].share })
        await button.scrollIntoViewIfNeeded()
        const box = (await button.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
        await page.screenshot({ path: `test-results/share-result-${viewport.width}-${locale}.png` })
        await button.tap()
        const shared = await page.evaluate(() => (window as unknown as ShareWindow).shared!)
        expect(shared).toHaveLength(1)
        expect(shared[0].text!.split('\n')).toHaveLength(4)
        expect(shared[0].text).toContain('1. Maksymilian: $1,300')
        expect(shared[0].url).toMatch(/\/monopoly\/$/)
        // Closing the sheet copies nothing behind the player's back.
        await page.evaluate(() => { (window as unknown as ShareWindow).closeSheet = true })
        await button.tap()
        expect(await page.evaluate(() => (window as unknown as ShareWindow).clipboard)).toBeUndefined()
      })
    })
  }
}

test.describe('without a share sheet', () => {
  test.use({ viewport: { width: 1280, height: 800 }, e2eConfig: { round: 10, dice: [1, 3, 1, 3], playerCash: [900, 1500] } })

  test('the result is copied', async ({ game, page }) => {
    void game
    await finish(page, 'en', false)
    await page.getByRole('button', { name: shareResultTexts.en.share }).click()
    await expect(page.locator('.share-result [role="status"]')).toHaveText(shareResultTexts.en.copied)
    expect(await page.evaluate(() => (window as unknown as ShareWindow).clipboard)).toMatch(/^🏆 Monopoly: Maksymilian wins!\n[\s\S]*\/monopoly\/$/)
    // Still under the pointer, it must not turn into a second main button.
    const background = (name: string) => page.locator('.panel__game-over').getByRole('button', { name })
      .evaluate((button) => Number(getComputedStyle(button).backgroundColor.match(/\d+/)![0]))
    expect(await background(shareResultTexts.en.share)).toBeGreaterThan(200)
    expect(await background('New game')).toBeLessThan(100)
    await page.screenshot({ path: 'test-results/share-result-1280.png' })
  })
})
