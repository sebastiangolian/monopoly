import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// With a mouse a purchase is decided in the middle of the board, where the dice are rolled; on a phone it stays at the edge.

const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { phase: game.phase, owner: game.owners[5] ?? null }
})
async function start(page: Page, locale: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
  await page.goto('/')
  await page.locator('.setup__start').click()
  await expect(page.locator('.phone-status__roll-target')).toBeVisible()
}
const SHEET = '[data-game-sheet="purchase"]'
/** Every number is a distance in pixels; a negative one means that the sheet reaches beyond that edge. */
const measure = (page: Page) => page.evaluate((selector) => {
  const box = (part: string) => document.querySelector(part)!.getBoundingClientRect()
  const [sheet, table, buy, dice] = [box(selector), box('.board__center'), box(`${selector} .panel__debt-actions button`), box('.phone-status__roll')]
  const middle = (part: DOMRect) => [part.x + part.width / 2, part.y + part.height / 2]
  return {
    left: Math.round(sheet.left - table.left), right: Math.round(table.right - sheet.right), top: Math.round(sheet.top), bottom: Math.round(innerHeight - sheet.bottom),
    hidden: document.querySelector(selector)!.scrollHeight - document.querySelector(selector)!.clientHeight,
    away: Math.round(Math.hypot(middle(buy)[0] - middle(dice)[0], middle(buy)[1] - middle(dice)[1])),
  }
}, SHEET)

// With little cash the sheet has the most to say: what is missing, how to raise it and another way.
for (const [width, height, locale, cash] of [[1440, 900, 'pl', 1500], [1024, 700, 'es', 150], [800, 1000, 'en', 150], [1280, 640, 'pl', 150]] as const) {
  test.describe(`${width}x${height} ${locale} with ${cash}`, () => {
    test.use({ viewport: { width, height }, e2eConfig: { dice: [2, 3], propertyOwners: { 39: 0 }, playerCash: [cash, 1500] } })
    test('the purchase opens on the table, near the dice', async ({ game, page }) => {
      void game
      await start(page, locale)
      await page.locator('.phone-status__roll-target').click()
      await expect(page.locator(SHEET)).toBeVisible()
      const found = await measure(page)
      const label = `distances in px: ${JSON.stringify(found)}`
      expect(Math.min(found.left, found.right), `inside the table, ${label}`).toBeGreaterThanOrEqual(0)
      expect(Math.min(found.top, found.bottom), `inside the window, ${label}`).toBeGreaterThanOrEqual(0)
      expect(found.hidden, `nothing to scroll, ${label}`).toBeLessThanOrEqual(0)
      expect(found.away, `from the dice to the button, ${label}`).toBeLessThan(300)
    })
  })
}

test.describe('a double click on the dice', () => {
  // The rents are under the dice of this window: the click has to find the button to do any harm.
  test.use({ viewport: { width: 1440, height: 900 }, e2eConfig: { dice: [2, 3] } })
  test('does not buy what it landed on', async ({ game, page }) => {
    void game
    await start(page, 'en')
    // As large as the sheet: whatever is under the mouse is the button.
    await page.addStyleTag({ content: `${SHEET} .panel__debt-actions button:first-child { position: fixed !important; inset: 0; height: 100%; z-index: 9 }` })
    await page.locator('.phone-status__roll-target').dblclick()
    await expect(page.locator(SHEET)).toBeVisible()
    await page.waitForTimeout(300)
    expect(await read(page)).toEqual({ phase: 'decision', owner: null })
    await page.locator(`${SHEET} .panel__debt-actions button`).first().click()
    await expect.poll(() => read(page)).toEqual({ phase: 'endTurn', owner: 0 })
  })
})

test.describe('a tablet', () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 3] } })
  test('keeps the purchase at the edge, beside the board', async ({ game, page }) => {
    void game
    await start(page, 'en')
    await page.locator('.phone-status__roll-target').tap()
    await expect(page.locator(SHEET)).toBeVisible()
    const found = await measure(page)
    expect(found.right, `the sheet is not on the table: ${JSON.stringify(found)}`).toBeLessThan(-300)
  })
})
