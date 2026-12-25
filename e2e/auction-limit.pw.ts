import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { autoBidTexts } from '../src/i18n/autoBid'
import { settled } from './helpers'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { phase: game.phase, owner: game.owners[6], cash: game.players[0].cash, bid: game.auction?.currentBid }
})
const auction = '[data-game-sheet="auction"]'
/** Oriental Avenue ($100) goes to auction; the second player is a person or a computer. */
async function start(page: Page, computer: boolean) {
  await page.goto('/')
  if (computer) await page.locator('.setup__segmented').nth(1).locator('label').last().click()
  await page.locator('.setup__start').click()
  await page.locator('.mobile-action-bar__actions > button').first().click()
  await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click()
  return settled(page.locator(auction))
}

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = autoBidTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [2, 4] } })
    test('the game bids against a computer up to the limit', async ({ game, page, browserName }) => {
      void game
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      const sheet = await start(page, true)
      const [limit, bid] = [sheet.locator('#auction-bid'), sheet.locator('button[type="submit"]')]
      await expect(sheet.locator('label[for="auction-bid"]')).toHaveText(t.limit.replace('{maximum}', '$1,500'))
      // The price of the space is the first proposal.
      await expect(limit).toHaveValue('100')
      await expect(bid).toHaveText(t.bid)
      expect(await sheet.locator('button').evaluateAll((buttons) => buttons.filter((button) => button.scrollWidth > button.clientWidth + 1).length)).toBe(0)

      // The computer gives more than $50, so the person decides again.
      await limit.fill('50')
      await bid.click()
      await expect.poll(async () => (await read(page)).bid).toBeGreaterThanOrEqual(50)
      await expect(sheet.locator('.panel__auction-outbid')).toHaveText(t.outbid.replace('{amount}', '$50'))
      await expect(sheet.locator('.panel__auction-outbid')).toBeInViewport({ ratio: 1 })
      expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate((name) => (window as unknown as AxeWindow).axe.run(name), auction))).toMatchObject({ violations: [] })
      await page.screenshot({ path: `test-results/limit-${width}.png` })

      await limit.fill('900')
      await bid.click()
      await expect(sheet).toHaveCount(0)
      const { owner, cash, phase } = await read(page)
      expect({ owner, phase }).toEqual({ owner: 0, phase: 'endTurn' })
      expect(cash).toBeGreaterThan(1500 - 400)
    })
  })
}

test.describe('two people', () => {
  test.use({ e2eConfig: { dice: [2, 4] } })
  test('nobody shows a limit to the other', async ({ game, page }) => {
    void game
    const sheet = await start(page, false)
    await expect(sheet.locator('button[type="submit"]')).not.toHaveText(autoBidTexts.en.bid)
    await sheet.locator('#auction-bid').fill('70')
    await sheet.locator('button[type="submit"]').click()
    await expect.poll(async () => (await read(page)).bid).toBe(70)
  })
})
