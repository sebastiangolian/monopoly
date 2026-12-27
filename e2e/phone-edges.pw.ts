import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// An installed game uses the whole screen: nothing to tap may lie under the camera, the rounded
// corners or the gesture bar. Small screens and large text keep the same screen usable.

type Insets = { top: number; right: number; bottom: number; left: number }

async function setInsets(page: Page, { top, right, bottom, left }: Insets) {
  const session = await page.context().newCDPSession(page)
  // Not in Playwright's list of commands yet; Chromium accepts it.
  await (session as unknown as { send: (method: string, params: object) => Promise<unknown> }).send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top, topMax: top, right, rightMax: right, bottom, bottomMax: bottom, left, leftMax: left },
  })
}

/** Everything a player reads or taps that reaches outside the given edges. */
const outside = (page: Page, edges: Insets) => page.evaluate(({ top, right, bottom, left }) =>
  Array.from(document.querySelectorAll<HTMLElement>('button, select, input:not([type="radio"]), .player-hud__card, .space, h2')).flatMap((element) => {
    const box = element.getBoundingClientRect()
    if (box.width < 2 || !element.checkVisibility({ visibilityProperty: true }) || box.top >= innerHeight) return []
    const over = Math.max(top - box.top, left - box.left, box.right - (innerWidth - right), box.bottom - (innerHeight - bottom))
    return over > 1 ? [`${element.className || element.tagName} by ${Math.round(over)} px`] : []
  }), edges)

const dice = [1, 2]
const devices = [
  { name: 'upright with a camera cutout', viewport: { width: 390, height: 844 }, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { name: 'on its side with a camera cutout', viewport: { width: 844, height: 390 }, insets: { top: 0, right: 47, bottom: 21, left: 47 } },
]

for (const { name, viewport, insets } of devices) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice } })

    test('the game keeps clear of the edges', async ({ game, page }) => {
      await setInsets(page, insets)
      await game.startGame()
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.app')!).paddingLeft), 'the edges are emulated').toBe(`${insets.left}px`)
      expect(await outside(page, insets), 'board').toEqual([])
      await game.roll()
      const purchase = page.locator('[data-game-sheet="purchase"]')
      await expect(purchase).toBeVisible({ timeout: 8_000 })
      await expect.poll(() => outside(page, insets), 'purchase').toEqual([])
      await purchase.locator('.panel__debt-actions > button').first().tap()
      for (const tab of ['players', 'properties', 'log']) {
        await page.locator(`#mobile-tab-${tab}`).tap()
        await expect(page.locator('.mobile-action-bar__actions > button').first(), tab).toBeInViewport({ ratio: 1 })
      }
      await page.locator('#mobile-tab-game').tap()
      await page.locator('.space').nth(6).locator('.space__details-trigger').tap()
      const details = await page.getByRole('dialog').locator('button').first().boundingBox()
      expect(details!.x + details!.width, 'the close button of the space details').toBeLessThanOrEqual(viewport.width - insets.right)
      await page.keyboard.press('Escape')
    })
  })
}

for (const { name, viewport, rootSize } of [
  { name: 'the smallest phone', viewport: { width: 320, height: 568 }, rootSize: 16 },
  { name: 'large text', viewport: { width: 412, height: 780 }, rootSize: 20 },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice } })

    test('a turn needs no sideways scrolling and every amount is whole', async ({ game, page }) => {
      await page.addInitScript((size) => addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${size}px` }), rootSize)
      await game.startGame()
      const none = { top: 0, right: 0, bottom: 0, left: 0 }
      expect(await outside(page, none), 'board').toEqual([])
      await game.roll()
      await expect(page.locator('[data-game-sheet="purchase"]')).toBeVisible({ timeout: 8_000 })
      await expect.poll(() => outside(page, none), 'purchase').toEqual([])
      const cut = await page.locator('.rent-strip dd, .player-hud__cash').evaluateAll((amounts) => amounts.filter((amount) => amount.scrollWidth > amount.clientWidth + 1).map((amount) => amount.textContent))
      expect(cut, 'amounts that do not fit').toEqual([])
    })
  })
}

for (const viewport of [{ width: 360, height: 640 }, { width: 640, height: 360 }, { width: 844, height: 390 }]) {
  test.describe(`large text at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice } })

    test('names can be typed, and the table and the cards keep clear of each other', async ({ game, page }) => {
      void game // installs the deterministic state before the app loads
      await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '20px' }))
      await page.goto('/')
      for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
      const field = await page.locator('.setup__player-name').first().evaluate((input) => input.getBoundingClientRect().width)
      expect(field, 'the width of the name field').toBeGreaterThan(130)
      await page.locator('.setup__start').tap()

      const layout = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const [card, dice, last, bar] = [box('.phone-space-card'), box('.phone-status__roll'), box('.player-hud__card:last-child'), box('.mobile-action-bar')]
        const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
        return { cardOverDice: overlap(card, dice), playerUnderBar: overlap(last, bar) }
      })
      expect(layout).toEqual({ cardOverDice: false, playerUnderBar: false })
    })
  })
}

// The browser's own text size setting, which size conditions in rem follow as well.
for (const { viewport, size } of [{ viewport: { width: 390, height: 740 }, size: 20 }, { viewport: { width: 412, height: 870 }, size: 24 }]) {
  test.describe(`browser text of ${size}px at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice } })

    test('the card piles leave the last event readable and every bid is in view', async ({ game, page }) => {
      await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: size } })
      await game.startGame()
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(`${size}px`)
      const covered = await page.evaluate(() => {
        const news = document.querySelector('.phone-status__event')!.getBoundingClientRect()
        return Array.from(document.querySelectorAll('.card-pile'), (pile) => pile.getBoundingClientRect()).some((pile) => pile.height > 0 && pile.top < news.bottom - 1 && pile.bottom > news.top + 1)
      })
      expect(covered, 'the piles cover the last event').toBe(false)
      await game.roll()
      await page.locator('[data-game-sheet="purchase"]').getByRole('button', { name: /^Pass/ }).tap({ timeout: 8_000 })
      const buttons = page.locator('[data-game-sheet="auction"] button')
      await expect(buttons.first()).toBeVisible()
      await expect.poll(() => buttons.evaluateAll((all) => Math.max(...all.map((button) => button.getBoundingClientRect().bottom)) <= innerHeight)).toBe(true)
    })
  })
}
