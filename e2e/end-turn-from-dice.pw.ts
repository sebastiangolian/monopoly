import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// With a mouse a turn is rolled for and ended in one place: the dice in the middle of the board.

const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { current: game.current, phase: game.phase }
})
const HINT = { en: 'Click here to end your turn', pl: 'Kliknij, aby zakończyć turę', es: 'Haz clic para terminar el turno' }

async function start(page: Page, locale: string) {
  await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
  await page.goto('/')
  await page.locator('.setup__start').click()
  await expect(page.locator('.phone-status__roll-target')).toBeVisible()
}

for (const [width, height, locale] of [[1440, 900, 'pl'], [1024, 700, 'es'], [800, 1000, 'en']] as const) {
  test.describe(`${width}x${height} ${locale}`, () => {
    test.use({ viewport: { width, height }, e2eConfig: { dice: [1, 2, 1, 3] } })

    test('a purchase and the end of the turn', async ({ game, page }) => {
      void game
      await start(page, locale)
      const { x, y, width: w, height: h } = (await page.locator('.phone-status__roll').boundingBox())!
      const [atX, atY] = [x + w / 2, y + h / 2]
      await page.mouse.click(atX, atY)
      await page.locator('[data-game-sheet="purchase"] .panel__debt-actions button').first().click({ timeout: 10_000 })
      await page.mouse.move(atX, atY)
      const target = page.locator('.phone-status__roll-target')
      await expect(target).toBeVisible()
      await page.waitForTimeout(300)
      expect(await target.evaluate((element) => [element.matches(':hover'), getComputedStyle(element).backgroundColor]), 'nothing covers the dice under the mouse').toEqual([true, 'rgba(0, 0, 0, 0)'])
      const hint = page.locator('.phone-status__roll-hint')
      await expect(hint).toHaveText(HINT[locale])
      const cut = await page.locator('.phone-status__roll').evaluate((tray) => {
        const [outer, inner] = [tray.getBoundingClientRect(), tray.querySelector('.phone-status__roll-hint')!.getBoundingClientRect()]
        return { left: inner.left - outer.left, right: outer.right - inner.right, bottom: outer.bottom - inner.bottom }
      })
      expect(Math.min(cut.left, cut.right, cut.bottom), `room around the words: ${JSON.stringify(cut)}`).toBeGreaterThanOrEqual(0)
      expect(await read(page)).toEqual({ current: 0, phase: 'endTurn' })
      await page.waitForTimeout(600)
      // The same place as for the roll.
      await page.mouse.click(atX, atY)
      await expect.poll(() => read(page)).toEqual({ current: 1, phase: 'roll' })
    })
  })
}

test.describe('a double click', () => {
  // Every roll ends on Baltic Avenue or Income Tax, which leave nothing to decide.
  test.use({ viewport: { width: 1280, height: 800 }, e2eConfig: { dice: [1, 2, 1, 2], propertyOwners: { 3: 0 } } })
  test('neither ends the turn it rolled for nor rolls for the next player', async ({ game, page }) => {
    void game
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await start(page, 'en')
    const twice = () => page.locator('.phone-status__roll-target').dblclick()
    await twice()
    await expect.poll(() => read(page)).toEqual({ current: 0, phase: 'endTurn' })
    await page.waitForTimeout(600)
    expect(await read(page)).toEqual({ current: 0, phase: 'endTurn' })
    await twice()
    await expect.poll(() => read(page)).toEqual({ current: 1, phase: 'roll' })
    await page.waitForTimeout(600)
    expect(await read(page)).toEqual({ current: 1, phase: 'roll' })
  })
})

test.describe('a finger', () => {
  test.use({ viewport: { width: 412, height: 783 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], propertyOwners: { 3: 0 } } })
  test('ends the turn only with the button', async ({ game, page }) => {
    void game
    await start(page, 'en')
    await page.locator('.phone-status__roll-target').tap()
    await expect.poll(() => read(page)).toEqual({ current: 0, phase: 'endTurn' })
    await expect(page.locator('.mobile-action-bar__actions > button').first()).toHaveText('End turn')
    await expect(page.locator('.phone-status__roll-target')).toHaveCount(0)
  })
})
