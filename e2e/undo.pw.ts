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
      // A tap right after the undo would be taken for one undo too many.
      await page.waitForTimeout(550)
      await page.locator('[data-game-sheet="purchase"] button').first().click()
      await expect(undo).toHaveCount(1)
      await next.click()
      await expect(undo).toHaveCount(0)
    })
  })
}

for (const [width, height] of [[280, 653], [390, 740], [740, 390], [844, 390], [932, 430]] as const) test.describe(`a debt ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], propertyOwners: { 1: 0, 3: 0 }, playerCash: [20, 1500] } })
  test('a mortgage too much can be taken back while the money is raised', async ({ game, page }) => {
    void game
    await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.locator('.panel__debt-manage').click()
    await page.locator('.panel__property-item').first().getByRole('button', { name: /Zastaw/ }).click()
    await expect.poll(async () => (await read(page)).cash).toBe(30)
    await page.screenshot({ path: 'test-results/undo-debt.png' })
    const cut = await page.locator('.mobile-action-bar__actions').evaluate((element) => [element, ...element.children].filter((part) => part.checkVisibility() && part.scrollWidth > part.clientWidth + 1).map((part) => part.textContent))
    expect(cut).toEqual([])
    await page.locator('.mobile-action-bar__undo').click()
    expect(await read(page)).toMatchObject({ cash: 0, mortgaged: [], phase: 'debt' })
  })
})

/**
 * Taps a button and, as soon as the screen has changed, twice more: at a point or on another button.
 * It happens inside the page and with its clock stopped, because on a slow computer even two frames can take longer
 * than the pause that is tested.
 */
const tapAgain = (page: Page, first: string, ...then: [string] | [number, number]) => page.evaluate(async ([selector, target]) => {
  const now = performance.now()
  performance.now = () => now
  document.querySelector<HTMLElement>(selector)!.click()
  await new Promise<void>((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => resolve())) })
  for (let tap = 0; tap < 2; tap++) {
    const button = typeof target[0] === 'string' ? document.querySelector<HTMLElement>(target[0]) : document.elementFromPoint(target[0], target[1]!) as HTMLElement
    if (!button) throw new Error(`nothing to tap at ${target.join()}`)
    button.click()
    // Two taps are two events; what the first one changed is there for the second.
    await new Promise((resolve) => { setTimeout(resolve) })
  }
  delete (performance as { now?: unknown }).now
}, [first, then] as const)

test.describe('a finger that taps once too often', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 4], propertyOwners: { 1: 0, 3: 0 } } })
  test('neither rolls the dice nor starts an auction', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__start').click()
    const undo = page.locator('.mobile-action-bar__undo')
    await page.locator('#mobile-tab-properties').click()
    await page.locator('.panel__property-item button:not([disabled])').first().click()
    const box = (await undo.boundingBox())!
    await tapAgain(page, '.mobile-action-bar__undo', box.x + 8, box.y + box.height / 2)
    await expect(undo).toHaveCount(0)
    expect(await read(page)).toMatchObject({ cash: 1500, phase: 'roll', last: 'undone' })

    // A purchase taken back opens the decision again, right under the finger.
    await page.waitForTimeout(600)
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await page.locator('[data-game-sheet="purchase"] .panel__debt-actions button').first().tap()
    const pass = '[data-game-sheet="purchase"] .panel__debt-actions button:nth-of-type(2)'
    await tapAgain(page, '.mobile-action-bar__undo', pass)
    expect(await read(page)).toMatchObject({ phase: 'decision', last: 'undone' })
    await page.waitForTimeout(600)
    await page.locator('[data-game-sheet="purchase"] .panel__debt-actions button').nth(1).tap()
    await expect.poll(async () => (await read(page)).phase).toBe('auction')
  })
})

test.describe('a house built while a decision waits', () => {
  for (const [width, height] of [[390, 740], [280, 653], [568, 320]] as const) {
    test.describe(`${width}x${height}`, () => {
      test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 4], propertyOwners: { 11: 0, 13: 0, 14: 0 } } })
      test('can be taken back in the sheet', async ({ game, page }) => {
        void game
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto('/')
        await page.locator('.setup__start').click()
        await page.locator('.mobile-action-bar__actions > button').first().click()
        const sheet = page.locator('[data-game-sheet="purchase"]')
        await expect(sheet).toBeVisible()
        const undo = sheet.locator('.panel__sheet-undo')
        await expect(undo).toHaveCount(0)
        await page.locator('.space').nth(11).locator('.space__details-trigger').dispatchEvent('click')
        await page.locator('.space-dialog [data-action="build-house"]').click()
        await page.locator('.space-dialog__close, .space-dialog button').first().press('Escape')
        await expect.poll(async () => (await read(page)).cash).toBe(1400)
        await undo.scrollIntoViewIfNeeded()
        await page.screenshot({ path: `test-results/sheet-undo-${width}.png` })
        await undo.click()
        expect(await read(page)).toMatchObject({ cash: 1500, buildings: {}, phase: 'decision' })
        await expect(undo).toHaveCount(0)
        expect(await sheet.evaluate((element) => element.contains(document.activeElement))).toBe(true)
      })
    })
  }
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
