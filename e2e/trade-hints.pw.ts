import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { adviceTexts } from '../src/i18n/advice'
import { settled } from './helpers'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { phase: game.phase, owner: game.owners[9], trade: game.trade?.request.properties }
})

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = adviceTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('a hint proposes a trade, and another one says what to answer', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => { localStorage.setItem('monopoly-language', value); localStorage.setItem('monopoly-hints', 'true') }, locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      // Each of the two has the street that the other lacks for a whole colour.
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { owners: { 6: 0, 8: 0, 9: 1, 11: 0, 13: 1, 14: 1 }, phase: 'endTurn' })
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()

      const hint = page.locator('.phone-status .advice--action')
      await expect(hint).toContainText('Connecticut Avenue')
      expect(await hint.evaluate((element) => {
        const box = element.getBoundingClientRect(), centre = document.querySelector('.board__center')!.getBoundingClientRect(), line = element.parentElement!
        return [box.left >= centre.left, box.right <= centre.right, box.bottom <= centre.bottom + 1, line.scrollHeight <= line.clientHeight + 1, element.scrollWidth <= element.clientWidth]
      }), 'inside the table, nothing cut').toEqual([true, true, true, true, true])
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.phone-status__event'))).violations.map(({ id }) => id)).toEqual([])

      // The form is filled in; it only has to be sent.
      await hint.click()
      const form = await settled(page.locator('[data-game-sheet="trade-create"]'))
      await expect(form.locator('fieldset').first().locator('input:checked')).toHaveCount(1)
      await expect(form.locator('fieldset').nth(1).locator('input:checked')).toHaveCount(1)
      await form.locator('button[type="submit"]').click()
      await expect.poll(() => read(page)).toEqual({ phase: 'trade', owner: 1, trade: [9] })

      // The other player sees an advice only after the device has been handed over.
      const sheet = page.locator('[data-game-sheet="trade-confirmation"]')
      await expect(sheet.locator('.panel__trade-reveal')).toBeVisible()
      await expect(sheet.locator('.advice')).toHaveCount(0)
      await sheet.locator('.panel__trade-reveal').click()
      await expect(sheet.locator('.advice')).toContainText(t.worth)
      await expect(sheet.locator('.panel__trade-actions button').first()).toBeInViewport({ ratio: 1 })
      expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await sheet.locator('.panel__trade-actions button').first().click()
      await expect.poll(async () => (await read(page)).owner).toBe(0)
    })
  })
}
