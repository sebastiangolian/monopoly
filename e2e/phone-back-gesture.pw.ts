import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Android's back gesture closes what is open instead of the whole app. A desktop browser has no such
// gesture, so the test replaces CloseWatcher and closes the newest watcher like the gesture does.

test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: { 1: 0 } } })

type Watcher = { onclose: (() => void) | null }

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }))

const replaceCloseWatcher = (page: Page) => page.addInitScript(() => {
  const open: Watcher[] = []
  class CloseWatcher {
    onclose: (() => void) | null = null
    constructor() { open.push(this) }
    destroy() { const index = open.indexOf(this); if (index >= 0) open.splice(index, 1) }
  }
  Object.assign(window, { CloseWatcher, openWatchers: open })
})

const waiting = (page: Page) => page.evaluate(() => (window as unknown as { openWatchers: Watcher[] }).openWatchers.length)
const goBack = (page: Page) => page.evaluate(() => { (window as unknown as { openWatchers: Watcher[] }).openWatchers.pop()?.onclose?.() })

test('back closes a tab, the space details, a trade, the settings and a question', async ({ game, page }) => {
  await replaceCloseWatcher(page)
  await game.startGame()
  expect(await waiting(page), 'nothing is open: back leaves the app').toBe(0)

  for (const tab of ['players', 'properties', 'log']) {
    await page.locator(`#mobile-tab-${tab}`).tap()
    await expect(page.locator(`#mobile-tab-${tab}`)).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => waiting(page)).toBe(1)
    await goBack(page)
    await expect(page.locator('#mobile-tab-game')).toHaveAttribute('aria-selected', 'true')
  }

  await page.locator('.space').nth(1).locator('.space__details-trigger').tap()
  await expect(page.locator('.space-dialog')).toBeVisible()
  await goBack(page)
  await expect(page.locator('.space-dialog')).toHaveCount(0)

  await page.locator('.mobile-action-bar__trade').tap()
  await expect(page.locator('[data-game-sheet="trade-create"]')).toBeVisible()
  await goBack(page)
  await expect(page.locator('[data-game-sheet="trade-create"]')).toHaveCount(0)

  await page.locator('.header__settings-button').tap()
  await expect(page.locator('.header__settings-menu')).toBeVisible()
  await goBack(page)
  await expect(page.locator('.header__settings-menu')).toBeHidden()

  await page.locator('.header__settings-button').tap()
  await page.locator('.header__restart').tap()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await goBack(page)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.locator('.board')).toBeVisible()
  expect(await waiting(page), 'every watcher is gone again').toBe(0)
})

test('back returns from the new game form to the saved game', async ({ game, page }) => {
  await replaceCloseWatcher(page)
  await game.startGame()
  await page.reload()
  await page.getByRole('button', { name: 'New game' }).tap()
  await expect(page.locator('.setup__saved-note')).toBeVisible()
  await goBack(page)
  await expect(page.getByRole('heading', { name: 'Saved game found' })).toBeVisible()
})

test('Escape closes only the settings and leaves the tab under them open', async ({ game, page }) => {
  // The browser's own CloseWatcher: Escape reaches it too, after the menu has handled the key.
  await game.startGame()
  await page.locator('#mobile-tab-properties').tap()
  await page.locator('.header__settings-button').tap()
  await expect(page.locator('.header__settings-menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.header__settings-menu')).toBeHidden()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await expect(page.locator('#mobile-tab-properties')).toHaveAttribute('aria-selected', 'true')
})

test('after unfolding, back still closes the details before the tab under them', async ({ game, page }) => {
  await replaceCloseWatcher(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await game.startGame()
  await page.locator('#mobile-tab-properties').click()
  await page.locator('.space').nth(1).locator('.space__details-trigger').click()
  await page.setViewportSize({ width: 390, height: 740 })
  await expect.poll(() => waiting(page)).toBe(2)
  await goBack(page)
  await expect(page.locator('.space-dialog')).toHaveCount(0)
  await expect(page.locator('#mobile-tab-properties')).toHaveAttribute('aria-selected', 'true')
})

test('what was typed in the new game form waits there', async ({ game, page }) => {
  await replaceCloseWatcher(page)
  await game.startGame()
  await page.reload()
  await page.getByRole('button', { name: 'New game' }).tap()
  await page.locator('.setup__add-player').tap()
  await page.locator('.setup__player-name').first().fill('Zofia')
  await goBack(page)
  await page.getByRole('button', { name: 'New game' }).tap()
  await expect(page.locator('.setup__player-name').first()).toHaveValue('Zofia')
  await expect(page.locator('.setup__player-name')).toHaveCount(3)
})
