import type { BrowserContext, Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The app and a forgotten browser tab share one saved game; the one left behind must not bring the old game back.

const SAVE_KEY = 'monopoly.game.save'
const savedEvents = (page: Page) => page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!).game.events as unknown[]).length, SAVE_KEY)
const DICE = [1, 3, 1, 3, 1, 3]
const roll = '.mobile-action-bar__actions > button:first-child'

/** Another window of the same browser, with the same dice. */
async function openWindow(context: BrowserContext): Promise<Page> {
  const page = await context.newPage()
  await page.addInitScript((dice) => Object.defineProperty(window, '__MONOPOLY_E2E__', { value: { dice } }), DICE)
  await page.goto('/monopoly/')
  return page
}

async function show(page: Page, state: 'visible' | 'hidden') {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
}

test.use({ viewport: { width: 390, height: 740 }, e2eConfig: { dice: DICE } })

test('a window left behind keeps the newer game and goes on with it', async ({ game, page, context }) => {
  await game.startGame()
  const app = await openWindow(context)
  // Both windows run on one computer here, so the first one is cut off from the news like a frozen tab.
  await page.evaluate(() => window.addEventListener('storage', (event) => event.stopImmediatePropagation(), true))
  await show(page, 'hidden')
  await app.getByRole('button', { name: 'Resume game' }).click()
  await app.locator(roll).click()
  await expect(app.getByRole('button', { name: 'End turn' })).toBeVisible({ timeout: 10_000 })
  await app.getByRole('button', { name: 'End turn' }).click()
  const events = await savedEvents(app)
  expect(events).toBeGreaterThan(3)

  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(await savedEvents(page), 'the old window left again').toBe(events)

  await show(page, 'visible')
  await expect(page.locator('.player-hud__cash').first()).toContainText('$1,300', { timeout: 10_000 })
  await expect(page.locator('.board .space').nth(4).locator('.token[data-player-number="1"]')).toHaveCount(1, { timeout: 10_000 })
  await expect(page.locator('.mobile-action-bar__status')).toContainText('Bob')
})

test('two windows side by side show the same game', async ({ game, page, context }) => {
  await game.startGame()
  const second = await openWindow(context)
  await second.getByRole('button', { name: 'Resume game' }).click()
  await second.locator(roll).click()
  await expect(page.locator('.player-hud__cash').first()).toContainText('$1,300', { timeout: 10_000 })
  await page.getByRole('button', { name: 'End turn' }).click()
  await expect(second.locator('.mobile-action-bar__status')).toContainText('Bob')
})

test('a new game form stays open while another window plays', async ({ game, page, context }) => {
  void game // installs the dice before the app loads
  await page.goto('/')
  await page.locator('.setup__player-name').first().fill('Zuzanna')
  const other = await openWindow(context)
  await other.locator('.setup__start').click()
  await expect(page.locator('.setup__saved-note')).toBeVisible()
  await expect(page.locator('.setup__player-name').first()).toHaveValue('Zuzanna')
})

test.describe('computers', () => {
  test('wait while nobody can see them', async ({ game, page }) => {
    void game // installs the dice before the app loads
    await page.goto('/')
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await page.locator('.setup__start').click()
    await page.locator(roll).click()
    await page.getByRole('button', { name: 'End turn' }).click({ timeout: 10_000 })
    await show(page, 'hidden')
    const events = await savedEvents(page)
    await page.waitForTimeout(3_000)
    expect(await savedEvents(page)).toBe(events)
    await show(page, 'visible')
    await expect.poll(() => savedEvents(page), { timeout: 10_000 }).toBeGreaterThan(events)
  })
})
