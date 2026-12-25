import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { adviceTexts } from '../src/i18n/advice'
import { raiseMoneyTexts } from '../src/i18n/raiseMoney'

const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { cash: game.players[0].cash, owners: game.owners, mortgaged: game.mortgaged, phase: game.phase }
})

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = raiseMoneyTexts[locale]
    // Oriental Avenue costs $100 and completes the light blues; a railroad brings in that much.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [2, 4], propertyOwners: { 5: 0, 8: 0, 9: 0 }, playerCash: [40, 1500] } })

    test('a mortgage pays for the space the player stands on', async ({ game, page, browserName }) => {
      void game
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => { localStorage.setItem('monopoly-language', value); localStorage.setItem('monopoly-hints', 'true') }, locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      const bar = page.locator('.mobile-action-bar__actions > button')
      await bar.first().click()

      const sheet = page.locator('[data-game-sheet="purchase"]')
      const raise = sheet.locator('.panel__raise-money')
      await expect(sheet.locator('.panel__money-short')).toContainText('60')
      await expect(sheet.locator('.advice')).toContainText(adviceTexts[locale].pass)
      await expect(raise).toBeFocused()
      await page.screenshot({ path: `test-results/raise-${width}.png` })
      expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      // The proposal names the railroad, and one tap mortgages it.
      await expect(sheet.locator('.panel__money-short')).toContainText('Reading Railroad')
      await expect(raise).toHaveText(`${t.raise} +$100`)
      expect(await sheet.locator('button').evaluateAll((buttons) => buttons.every((button) => button.scrollWidth <= button.clientWidth))).toBe(true)
      await raise.click()
      await expect.poll(() => read(page)).toMatchObject({ cash: 140, mortgaged: [5], phase: 'decision' })
      await expect(sheet.locator('.panel__debt-actions > button').first()).toBeFocused()
      await expect(sheet.locator('.panel__debt-actions > button').first()).toBeEnabled()
      await page.waitForTimeout(600)
      await sheet.locator('.panel__sheet-undo').click()
      await expect.poll(() => read(page)).toMatchObject({ cash: 40, mortgaged: [] })
      await page.waitForTimeout(600)

      // The player can also choose in the properties.
      const other = sheet.locator('.panel__raise-other')
      await other.click()
      await expect(sheet).toHaveCount(0)
      await expect(page.locator('#mobile-tab-properties')).toHaveAttribute('aria-selected', 'true')
      await expect(page.locator('#mobile-properties-panel')).toBeFocused()
      await expect(bar.first()).toBeDisabled()
      await expect(bar.first()).toContainText('60')

      // Back to the decision, and to the properties again.
      await bar.filter({ hasText: t.back }).click()
      await expect(sheet).toBeVisible()
      await other.click()

      await page.locator('[data-space-index="5"] .panel__property-actions button:not([disabled])').click()
      await expect.poll(async () => (await read(page)).cash).toBe(140)
      await expect(bar.first()).toBeEnabled()
      await page.screenshot({ path: `test-results/raised-${width}.png` })
      const small = await page.locator('.mobile-action-bar__actions').evaluate((element) => ({
        fits: element.scrollWidth <= element.clientWidth,
        inBar: [...element.children].every((button) => button.getBoundingClientRect().height <= element.closest('.mobile-action-bar')!.getBoundingClientRect().height),
        cut: [...element.children].filter((button) => button.scrollWidth > button.clientWidth + 1).length,
      }))
      expect(small).toEqual({ fits: true, inBar: true, cut: 0 })

      // What was just mortgaged is taken back with the arrow, not by paying interest for it.
      await expect(page.locator('[data-space-index="5"]').getByRole('button').and(page.locator(':enabled'))).toHaveCount(0)

      // The mortgage can still be taken back; then the money is missing again.
      await page.locator('.mobile-action-bar__undo').click()
      await expect(bar.first()).toBeDisabled()
      await page.locator('[data-space-index="5"] .panel__property-actions button:not([disabled])').click()
      await bar.first().click()
      await expect.poll(async () => (await read(page)).owners[6]).toBe(0)
      expect(await read(page)).toMatchObject({ cash: 40, mortgaged: [5], phase: 'endTurn' })
    })
  })
}

test.describe('nothing to mortgage', () => {
  test.use({ e2eConfig: { dice: [2, 4], playerCash: [40, 1500] } })
  test('the auction starts at once', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await expect(page.locator('[data-game-sheet="auction"]')).toBeVisible()
  })
})

test.describe('a trade instead of a mortgage', () => {
  test.use({ e2eConfig: { dice: [2, 4], propertyOwners: { 5: 0, 15: 1 }, playerCash: [40, 1500] } })
  test('the decision is there again when the form is closed', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.locator('.panel__raise-other').click()
    await page.locator('.space').nth(15).locator('.space__details-trigger').click()
    await page.locator('.space-dialog__trade').click()
    // With the focus inside, the form also listens to the keyboard.
    await expect(page.locator('[data-game-sheet="trade-create"] .mobile-game-sheet__close')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-game-sheet="purchase"]')).toBeVisible()
  })
})

test('bail is raised in the same way', async ({ page }) => {
  await page.goto('/')
  await page.locator('.setup__start').click()
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, { owners: { 5: 0 }, phase: 'jail' })
    Object.assign(save.game.players[0], { cash: 20, position: 10, inJail: true })
    localStorage.setItem('prepared', JSON.stringify(save))
  })
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  const jail = page.locator('[data-game-sheet="jail"]')
  // A double tap raises the money, but does not pay as well.
  await jail.locator('.panel__raise-money').dblclick()
  await expect(jail.locator('.panel__sheet-undo')).toBeVisible()
  expect((await read(page)).phase).toBe('jail')
  await page.waitForTimeout(600)
  await jail.locator('.panel__debt-actions > button').first().click()
  await expect.poll(async () => (await read(page)).cash).toBe(70)
  expect((await read(page)).phase).toBe('roll')
})
