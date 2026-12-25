import { test, expect } from './fixtures'
import { peopleOutTexts } from '../src/i18n/peopleOut'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = peopleOutTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('when the only person is out, the result is one tap away', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__add-player').click()
      for (const seat of [1, 2]) await page.locator('.setup__segmented').nth(seat).locator('label').last().click()
      await page.locator('.setup__start').click()
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { current: 0, owners: { 39: 1, 6: 2, 5: 0, 8: 0 }, mortgaged: [5, 8], phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: 900 } })
        save.game.players[0].cash = 0
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      await page.locator('[data-game-sheet="debt"] .panel__debt-actions > button').last().click()
      await page.locator('[role="alertdialog"] button').first().click()

      const notice = page.locator('.panel__bankruptcy')
      await expect(notice).toContainText(t.note)
      const result = notice.locator('.panel__notice-result')
      await expect(result).toHaveText(t.result)
      await expect(notice.locator('.panel__notice-close')).toHaveText(t.watch)
      await notice.locator('.panel__notice-close').scrollIntoViewIfNeeded()
      expect(await notice.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__bankruptcy'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/people-out-${width}.png` })

      // Whoever watches can still go to the end later; there is no "my turn" any more.
      await notice.locator('.panel__notice-close').click()
      await expect(notice).toHaveCount(0)
      const skip = page.locator('.mobile-action-bar__actions > button', { hasText: t.result })
      await expect(skip).toBeVisible()
      await page.screenshot({ path: `test-results/people-bar-${width}.png` })
      await expect(skip).toBeInViewport({ ratio: 1 })
      expect(await skip.evaluate((button) => button.scrollWidth <= button.clientWidth)).toBe(true)
      await skip.click()
      await expect(page.locator('.panel__game-over')).toBeVisible({ timeout: 15_000 })
    })
  })
}

test.describe('with moving pieces', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' })
  test('the rest of the game is not played piece by piece', async ({ page }) => {
    await page.goto('/')
    await page.locator('.setup__add-player').click()
    for (const seat of [1, 2]) await page.locator('.setup__segmented').nth(seat).locator('label').last().click()
    await page.locator('.setup__start').click()
    await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
      Object.assign(save.game, { current: 0, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: 900 } })
      save.game.players[0].cash = 0
      localStorage.setItem('prepared', JSON.stringify(save))
    })
    await page.goto('icon.svg')
    await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
    await page.goto('/')
    await page.locator('.setup--saved .setup__start').click()
    await page.locator('[data-game-sheet="debt"] .panel__debt-actions > button').last().click()
    await page.locator('[role="alertdialog"] button').first().click()
    await page.locator('.panel__notice-result').click()
    await expect(page.locator('.panel__game-over')).toBeVisible({ timeout: 4000 })
  })
})
