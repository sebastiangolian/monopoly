import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { debtPlanTexts } from '../src/i18n/debtPlan'
import { settled } from './helpers'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { phase: game.phase, mortgaged: [...game.mortgaged].sort((a: number, b: number) => a - b), cash: game.players.map((player: { cash: number }) => player.cash) }
})
/** Puts the first player in debt to the second, in place of the game that was just started. */
async function owe(page: Page, amount: number) {
  await page.evaluate((sum) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, { owners: { 1: 0, 3: 0, 5: 0, 11: 0, 13: 0, 39: 1 }, buildings: { 1: 2, 3: 2 }, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: sum } })
    save.game.players[0].cash = 40
    localStorage.setItem('prepared', JSON.stringify(save))
  }, amount)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
}

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = debtPlanTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('a debt names what would pay it, and one tap does it', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await owe(page, 200)
      const sheet = await settled(page.locator('[data-game-sheet="debt"]'))
      const plan = sheet.locator('.panel__debt-plan')
      await expect(plan).toHaveText(`${t.short.replace('{amount}', '$160')} ${t.mortgage.replace('{spaces}', 'St. Charles Place, Reading Railroad')}`)
      const raise = sheet.locator('.panel__debt-raise')
      await expect(raise).toHaveText(`${t.raise} +$170`)
      expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      expect(await sheet.locator('button').evaluateAll((buttons) => buttons.every((button) => button.scrollWidth <= button.clientWidth))).toBe(true)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="debt"]'))).violations.map(({ id }) => id)).toEqual([])

      // The two spaces are mortgaged; the payment takes the place of the proposal, with the focus on it.
      await raise.click()
      await expect.poll(() => read(page)).toEqual({ phase: 'debt', mortgaged: [5, 11], cash: [210, 1500] })
      const pay = sheet.locator('.panel__debt-actions > button').first()
      await expect(pay).toBeEnabled()
      await expect(pay).toBeFocused()
      await expect(plan).toHaveCount(0)
      expect(await pay.evaluate((button) => button.clientWidth / button.parentElement!.clientWidth)).toBeGreaterThan(0.9)

      // All of it is one move to take back.
      await page.waitForTimeout(600)
      await sheet.locator('.panel__sheet-undo').click()
      await expect.poll(() => read(page)).toEqual({ phase: 'debt', mortgaged: [], cash: [40, 1500] })
      // The first tap after taking a move back is not taken for another one.
      await page.waitForTimeout(600)
      // A double tap raises the money, but does not pay as well.
      await raise.dblclick()
      await expect(pay).toBeEnabled()
      expect(await read(page)).toEqual({ phase: 'debt', mortgaged: [5, 11], cash: [210, 1500] })
      await page.waitForTimeout(600)
      await pay.click()
      await expect.poll(() => read(page)).toEqual({ phase: 'endTurn', mortgaged: [5, 11], cash: [10, 1700] })
    })
  })
}

test('nobody goes bankrupt by mistake', async ({ page }) => {
  await page.goto('/')
  await page.locator('.setup__start').click()
  await owe(page, 200)
  const t = debtPlanTexts.en
  const sheet = await settled(page.locator('[data-game-sheet="debt"]'))
  const declare = sheet.locator('.panel__debt-actions > button').last()
  await declare.click()
  await expect(page.locator('[role="alertdialog"]')).toContainText(t.stillPayable)
  await page.keyboard.press('Escape')
  await sheet.locator('.panel__debt-manage').click()
  await expect(page.locator('.panel__property-item')).toHaveCount(5)

  // Everything together is not enough: no proposal and no such remark.
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await owe(page, 2000)
  await expect(sheet.locator('.panel__debt-plan')).toHaveText(`${t.short.replace('{amount}', '$1,960')} ${t.notEnough.replace('{amount}', '$400')}`)
  await expect(sheet.locator('.panel__debt-raise')).toHaveCount(0)
  await sheet.locator('.panel__debt-actions > button').last().click()
  await expect(page.locator('[role="alertdialog"]')).toBeVisible()
  await expect(page.locator('[role="alertdialog"]')).not.toContainText(t.stillPayable)
})
