import type { BrowserContext, Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The app and a forgotten browser tab share one saved game; the one left behind must not bring the old game back.

const SAVE_KEY = 'monopoly.game.save'
const savedEvents = (page: Page) => page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!).game.events as unknown[]).length, SAVE_KEY)
const DICE = [1, 3, 1, 3, 1, 3, 1, 3]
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

test('going back to the saved game after another window has played on', async ({ game, page, context }) => {
  await game.startGame()
  await page.locator(roll).click()
  await page.getByRole('button', { name: 'End turn' }).click({ timeout: 10_000 })
  await page.reload()
  await page.getByRole('button', { name: 'Resume game' }).click()
  const app = await openWindow(context)
  await app.getByRole('button', { name: 'Resume game' }).click()
  // The first window drops the game and stops at the form of a new one.
  await page.locator('.header__settings-button').click()
  await page.locator('.header__restart').click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete this game' }).click()
  await expect(page.locator('form.setup')).toBeVisible()
  await app.locator(roll).click()
  await app.getByRole('button', { name: 'End turn' }).click({ timeout: 10_000 })

  await page.locator('.setup__saved-note button').click()
  await page.getByRole('button', { name: 'Resume game' }).click()
  await expect(page.locator('.mobile-action-bar__status')).toContainText('Alice')
  await page.locator(roll).click()
  // From space 4 to Vermont Avenue: the game goes on.
  await expect(page.locator('[data-game-sheet="purchase"]')).toBeVisible({ timeout: 10_000 })
})

test('a game that was given up in another window stays gone', async ({ game, page, context }) => {
  await game.startGame()
  const app = await openWindow(context)
  await app.getByRole('button', { name: 'Resume game' }).click()
  await app.locator('.header__settings-button').click()
  await app.locator('.header__restart').click()
  await app.getByRole('alertdialog').getByRole('button', { name: 'Delete this game' }).click()
  await expect(app.locator('form.setup')).toBeVisible()
  await page.waitForTimeout(200)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBeNull()
})

test('a tab with an older version of the app cannot bring an old game back', async ({ game, page, context }) => {
  await game.startGame()
  const old = await context.newPage()
  await old.goto('/monopoly/build.txt')
  const oldSave = await old.evaluate((key) => localStorage.getItem(key)!, SAVE_KEY)
  await page.locator(roll).click()
  await page.getByRole('button', { name: 'End turn' }).click({ timeout: 10_000 })
  const events = await savedEvents(page)
  // What earlier versions did whenever their tab was left.
  await old.evaluate(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, oldSave])
  await expect.poll(() => savedEvents(page)).toBe(events)
  await expect(page.locator('.mobile-action-bar__status')).toContainText('Bob')
})

test('coming back shows the board as it is now, without the moves in between', async ({ game, page, context }) => {
  await game.startGame()
  await page.evaluate(() => window.addEventListener('storage', (event) => event.stopImmediatePropagation(), true))
  await show(page, 'hidden')
  const app = await openWindow(context)
  await app.getByRole('button', { name: 'Resume game' }).click()
  const end = app.getByRole('button', { name: 'End turn' })
  // Both pay the tax on space 4, then Alice buys Vermont Avenue and Bob pays rent there.
  for (const buys of [false, false, true, false]) {
    await app.locator(roll).click()
    if (buys) await app.locator('[data-game-sheet="purchase"]').getByRole('button', { name: /^Buy/ }).click({ timeout: 10_000 })
    await end.click({ timeout: 10_000 })
  }
  await show(page, 'visible')
  await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 500 })
  const spaces = (window: Page) => window.locator('.board .space').evaluateAll((all) => all.map((space) => space.querySelectorAll('.token[data-player-number]').length))
  await expect(app.locator('.token--moving')).toHaveCount(0)
  expect(await spaces(page)).toEqual(await spaces(app))
  await expect(page.locator(roll)).not.toHaveAttribute('aria-disabled', 'true')
})

test('only one of two visible windows plays for the computers', async ({ page, context }) => {
  await page.goto('/monopoly/')
  await page.locator('input[name="player-controller-1"][value="computer"]').check()
  await page.locator('.setup__start').click()
  const second = await context.newPage()
  await second.goto('/monopoly/')
  await second.getByRole('button', { name: 'Resume game' }).click()
  const held = () => page.evaluate(async () => (await navigator.locks.query()))
  await expect.poll(async () => { const { held: h, pending } = await held(); return [h?.length, pending?.length] }).toEqual([1, 1])
  await page.close()
  await expect.poll(() => second.evaluate(async () => (await navigator.locks.query()).held?.length)).toBe(1)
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

test('a game opened from a file takes the other window back to its moment', async ({ game, page, context }) => {
  await game.startGame()
  const envelope = await page.evaluate((key) => localStorage.getItem(key)!, SAVE_KEY)
  const before = await savedEvents(page)
  await page.locator(roll).click()
  await expect(page.locator('.player-hud__cash').first()).toContainText('$1,300', { timeout: 10_000 })
  expect(await savedEvents(page)).toBeGreaterThan(before)

  const second = await openWindow(context)
  await second.getByRole('button', { name: 'New game' }).click()
  await second.locator('.finished-games__open').click()
  await second.locator('.open-game-file input').setInputFiles({ name: 'monopoly.txt', mimeType: 'text/plain', buffer: Buffer.from(envelope) })
  await second.locator('.game-file .setup__start').click()
  await expect(page.locator('.player-hud__cash').first(), 'the first window follows').toContainText('$1,500', { timeout: 10_000 })
  // Leaving either window keeps the opened moment too.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  expect(await savedEvents(second)).toBe(before)
  await second.locator(roll).click()
  await expect(page.locator('.player-hud__cash').first()).toContainText('$1,300', { timeout: 10_000 })
})

test('a log filtered by a player starts over with the new game of another window', async ({ game, page, context }) => {
  const rolls = (target: Page, seats: number) => target.evaluate(([key, count]) => {
    const save = JSON.parse(localStorage.getItem(key as string)!)
    for (let index = 0; index < 16; index++) save.game.events.push({ id: save.game.events.length + 1, turn: 1, actorId: index % (count as number), type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' })
    localStorage.setItem(key as string, JSON.stringify(save))
  }, [SAVE_KEY, seats] as const)
  await game.startGame({ players: ['Alice', 'Bob', 'Cid', 'Dan'] })
  const other = await openWindow(context)
  await rolls(other, 4)
  await page.locator('#mobile-tab-log').click()
  await page.locator('.game-log__filter-player').nth(3).click()
  await expect(page.locator('.game-log__entry')).toHaveCount(4)

  await other.locator('.setup--saved button').last().click()
  for (let count = 4; count > 2; count--) await other.locator('.setup__remove-player').last().click()
  await other.locator('.setup__start').click()
  await expect(page.locator('.player-hud__card')).toHaveCount(2)
  const third = await openWindow(context)
  await rolls(third, 2)
  await expect(page.locator('.game-log__filter button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.game-log__entry').nth(10)).toBeAttached()
})
