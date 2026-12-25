import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { undoTexts } from '../src/i18n/undo'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { cash: game.players[0].cash, owners: game.owners, buildings: game.buildings, mortgaged: game.mortgaged, phase: game.phase, last: game.events.at(-1).type }
})

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = undoTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [2, 4, 1, 3], propertyOwners: { 8: 0, 9: 0 } } })

    test('a purchase and buildings are taken back one by one', async ({ game, page, browserName }) => {
      void game
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__player-name').first().fill('Aleksandra Konstancja')
      await page.locator('.setup__start').click()
      const undo = page.locator('.mobile-action-bar__undo')
      const next = page.locator('.mobile-action-bar__actions > button').first()
      await expect(undo).toHaveCount(0)
      await next.click()
      await page.locator('[data-game-sheet="purchase"] button').first().click()
      await expect(undo).toHaveAccessibleName(t.undo)
      await page.locator('#mobile-tab-properties').click()
      const buildAll = page.locator('.panel__build-group, [class*="build-group"] button').first()
      await (await buildAll.count() ? buildAll : page.locator('.panel__property-item button:not([disabled])').first()).click()
      await expect.poll(async () => Object.keys((await read(page)).buildings).length).toBeGreaterThan(0)
      const built = await read(page)

      const bar = await page.locator('.mobile-action-bar__actions').evaluate((element) => ({
        fits: element.scrollWidth <= element.clientWidth,
        cut: [...element.querySelectorAll('button')].filter((button) => button.scrollWidth > button.clientWidth + 1).length,
        small: [...element.querySelectorAll('button')].filter((button) => button.getBoundingClientRect().width < 40 || button.getBoundingClientRect().height < 40).length,
      }))
      expect(bar).toEqual({ fits: true, cut: 0, small: 0 })
      const action = await next.evaluate((element) => ({ inBar: element.getBoundingClientRect().height <= element.closest('.mobile-action-bar')!.getBoundingClientRect().height, width: element.getBoundingClientRect().width }))
      expect(action.inBar).toBe(true)
      expect(action.width).toBeGreaterThan(70)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.mobile-action-bar'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/undo-${width}.png` })

      await undo.click()
      expect(await read(page)).toMatchObject({ cash: 1400, buildings: {}, phase: 'endTurn', last: 'undone' })
      expect(built.cash).toBeLessThan(1400)
      await page.locator('#mobile-tab-log').click()
      await expect(page.locator('.game-log')).toContainText(t.log.replace('{player} ', ''))
      await undo.click()
      expect(await read(page)).toMatchObject({ cash: 1500, owners: { 8: 0, 9: 0 }, phase: 'decision', last: 'undone' })
      expect((await read(page)).owners[6]).toBeUndefined()
      await expect(undo).toHaveCount(0)

      // The decision is open again; what follows the next move cannot be taken back any more.
      await page.locator('[data-game-sheet="purchase"] button').first().click()
      await expect(undo).toHaveCount(1)
      await next.click()
      await expect(undo).toHaveCount(0)
    })
  })
}

test.describe('a debt', () => {
  test.use({ viewport: { width: 280, height: 653 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], propertyOwners: { 1: 0, 3: 0 }, playerCash: [20, 1500] } })
  test('a mortgage too much can be taken back while the money is raised', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.locator('.panel__debt-manage').click()
    await page.locator('.panel__property-item').first().getByRole('button', { name: /Mortgage/ }).click()
    await expect.poll(async () => (await read(page)).cash).toBe(30)
    await page.screenshot({ path: 'test-results/undo-debt.png' })
    expect(await page.locator('.mobile-action-bar__actions').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    await page.locator('.mobile-action-bar__undo').click()
    expect(await read(page)).toMatchObject({ cash: 0, mortgaged: [], phase: 'debt' })
  })
})

test('another window follows, and does not bring the move back', async ({ page, context }) => {
  await page.goto('/')
  await page.locator('.setup__start').click()
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    save.game.owners = { 6: 0, 8: 0, 9: 0 }
    localStorage.setItem('prepared', JSON.stringify(save))
  })
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  const other = await context.newPage()
  await other.goto('/')
  await other.locator('.setup--saved .setup__start').click()
  await page.locator('#mobile-tab-properties').click()
  await page.locator('.panel__property-item button:not([disabled])').first().click()
  await expect.poll(async () => Object.keys((await read(other)).buildings).length + (await read(other)).mortgaged.length).toBe(1)
  await expect(other.locator('.mobile-action-bar__undo')).toHaveCount(0)
  await page.locator('.mobile-action-bar__undo').click()
  await other.bringToFront()
  await other.waitForTimeout(500)
  expect(await read(other)).toMatchObject({ cash: 1500, buildings: {}, mortgaged: [], last: 'undone' })
  await expect(other.locator('.player-hud')).toContainText('$1,500')
})
