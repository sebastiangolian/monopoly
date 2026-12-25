import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { counterOfferTexts } from '../src/i18n/counterOffer'
import { settled } from './helpers'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { phase: game.phase, current: game.current, owners: game.owners, cash: game.players.map((player: { cash: number }) => player.cash), proposer: game.trade?.proposerId }
})
/** Puts a prepared moment in place of the game that was just started. */
async function prepare(page: Page, change: string) {
  await page.evaluate((code) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    new Function('game', code)(save.game)
    localStorage.setItem('prepared', JSON.stringify(save))
  }, change)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
}
const OFFER = `game.owners = { 5: 1, 6: 0, 8: 0, 15: 0, 12: 1 }; game.phase = 'trade'
  game.trade = { proposerId: 0, recipientId: 1, offer: { cash: 100, properties: [], jailFreeCards: [] }, request: { cash: 0, properties: [5], jailFreeCards: [] }, resumePhase: 'roll' }`

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = counterOfferTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('two people bargain until one of them agrees', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await prepare(page, OFFER)
      const sheet = page.locator('[data-game-sheet="trade-confirmation"]')
      await sheet.locator('.panel__trade-reveal').click()
      const counter = sheet.locator('.panel__trade-counter')
      await expect(counter).toHaveText(t.open)
      await counter.scrollIntoViewIfNeeded()
      expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.screenshot({ path: `test-results/counter-sheet-${width}.png` })
      await counter.click()

      // The offer turned around: the player who answers gives the railroad and gets the cash.
      const form = await settled(page.locator('[data-game-sheet="trade-create"]'))
      await expect(form.locator('h2')).toHaveText(t.title)
      await expect(form.locator('#trade-offer-cash')).toHaveValue('0')
      await expect(form.locator('#trade-request-cash')).toHaveValue('100')
      await expect(form.locator('fieldset').first().locator('input:checked')).toHaveCount(1)
      await expect(form.locator('.trade-form__partner')).toHaveCount(1)
      expect(await form.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="trade-create"]'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/counter-form-${width}.png` })

      // Closing the form is no answer.
      await page.keyboard.press('Escape')
      await expect(sheet).toBeVisible()
      expect(await read(page)).toMatchObject({ phase: 'trade', proposer: 0 })
      // The keyboard is back on the button that opened the form, not on Reject.
      await expect(counter).toBeFocused()
      await counter.click()
      // Pennsylvania Railroad on top of the cash.
      await form.locator('fieldset').nth(1).locator('.trade-form__chip').last().click()
      await form.locator('button[type="submit"]').click()
      await expect.poll(async () => (await read(page)).proposer).toBe(1)
      await expect(form).toHaveCount(0)

      // The device goes back to the first player, who agrees; it is still their turn.
      await sheet.locator('.panel__trade-reveal').click()
      await expect(sheet.locator('.panel__trade-counter')).toBeVisible()
      await sheet.locator('.panel__trade-actions button').first().click()
      expect(await read(page)).toMatchObject({ phase: 'roll', current: 0, owners: { 5: 0, 15: 1 }, cash: [1400, 1600] })
    })
  })
}

test('a computer answers a counter-offer as the form said', async ({ page }) => {
  await page.goto('/')
  await page.locator('.setup__segmented').first().locator('label').last().click()
  await page.locator('.setup__start').click()
  // The computer is the first player; it keeps its turn after the answer.
  await prepare(page, OFFER)
  const sheet = page.locator('[data-game-sheet="trade-confirmation"]')
  await sheet.locator('.panel__trade-counter').click()
  const form = await settled(page.locator('[data-game-sheet="trade-create"]'))
  await form.locator('#trade-request-cash').fill('1200')
  await expect(form.locator('.trade-form__agree')).toBeVisible()
  await form.locator('.trade-form__agree').click()
  await form.locator('button[type="submit"]').click()
  await expect.poll(async () => (await read(page)).owners[5], { timeout: 15_000 }).toBe(0)
})
