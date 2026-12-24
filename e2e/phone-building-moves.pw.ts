import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Buying and building are seen on the board: the owner's tag is stamped, a new house drops onto the street.

test.use({
  viewport: { width: 412, height: 780 }, hasTouch: true, isMobile: true,
  e2eConfig: { dice: [2, 4], propertyOwners: { 1: 0, 3: 0 }, buildings: { 1: 1 } },
})

/** Remembers every animation of a space from now on. */
const record = (page: Page) => page.addInitScript(() => {
  const started: string[] = []
  Object.defineProperty(window, '__started', { value: started })
  const animate = Element.prototype.animate
  Element.prototype.animate = function (keyframes, options) {
    const id = typeof options === 'object' ? options.id ?? '' : ''
    if (id.startsWith('space-')) started.push(`${id} ${this.className instanceof SVGAnimatedString ? this.className.baseVal : this.className}`)
    return animate.call(this, keyframes, options)
  }
})
const started = (page: Page) => page.evaluate(() => (window as unknown as { __started: string[] }).__started.filter((entry) => !entry.startsWith('space-glow')))

test('a purchase and a new house move, the board as it was does not', async ({ game, page }) => {
  await record(page)
  await game.startGame()
  expect(await started(page), 'nothing moves when the board appears').toEqual([])

  await page.locator('#mobile-tab-properties').tap()
  await page.getByRole('button', { name: /Build house/ }).first().tap()
  await expect.poll(() => started(page)).toEqual(['space-built building building--house'])
  await page.locator('#mobile-tab-game').tap()

  await game.roll()
  const purchase = page.locator('[data-game-sheet="purchase"]')
  await expect(purchase.locator('.rent-strip .building--house')).toHaveCount(4)
  await purchase.locator('.panel__debt-actions > button').first().tap()
  await expect.poll(async () => (await started(page)).at(-1)).toMatch(/^space-bought space__ownership/)
})

test('nothing moves with reduced motion', async ({ game, page }) => {
  await record(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await game.startGame()
  await page.locator('#mobile-tab-properties').tap()
  await page.getByRole('button', { name: /Build house/ }).first().tap()
  await expect(page.locator('.space').nth(3).locator('.building')).toHaveCount(1)
  expect(await started(page)).toEqual([])
})
