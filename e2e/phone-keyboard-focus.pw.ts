import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// A turn played with the keyboard only: the focus used to fall back to the start of the page.

const primary = (page: Page) => page.locator('.mobile-action-bar__actions > button').first()

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 3, 1, 3, 1, 2] } })

    test('the focus follows the next step', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').focus()
      await page.keyboard.press('Enter')
      await expect(primary(page)).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      const purchase = page.locator('[data-game-sheet=purchase]')
      await expect(purchase.getByRole('button').first()).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(purchase).toHaveCount(0)
      await expect(primary(page)).toHaveText('End turn')
      await expect(primary(page)).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(primary(page)).toHaveText('Roll dice')
      await expect(primary(page)).toBeFocused()
    })

    test('it waits on the action bar for a computer and comes back', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await page.locator('.setup__start').focus()
      await page.keyboard.press('Enter')
      await expect(primary(page)).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      const purchase = page.locator('[data-game-sheet=purchase]')
      await expect(purchase.getByRole('button').first()).toBeFocused()
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(primary(page)).toHaveText('End turn')
      await page.waitForTimeout(600)
      await page.keyboard.press('Enter')
      await expect(page.locator('.mobile-action-bar--computer')).toBeFocused()
      await expect(primary(page)).toHaveText('Roll dice', { timeout: 20000 })
      await expect(primary(page)).toBeFocused()
    })

    test('it leaves a player alone who reads another tab', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await page.locator('.setup__start').tap()
      await primary(page).tap()
      await page.locator('[data-game-sheet=purchase]').getByRole('button').first().tap()
      await expect(primary(page)).toHaveText('End turn')
      await page.waitForTimeout(600)
      await primary(page).tap()
      await page.locator('#mobile-tab-log').focus()
      await expect(primary(page)).toHaveText('Roll dice', { timeout: 20000 })
      await expect(page.locator('#mobile-tab-log')).toBeFocused()
    })
  })
}

const eventTypes = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.events.map((event: { type: string }) => event.type) as string[])

test.describe('keys that come too soon', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 3, 1, 3] } })

  test('a held or repeated Enter on Buy does not end the turn', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__start').tap()
    await primary(page).tap()
    await expect(page.locator('[data-game-sheet=purchase]').getByRole('button').first()).toBeFocused()
    await page.waitForTimeout(600)
    await page.keyboard.down('Enter')
    for (let repeat = 0; repeat < 12; repeat++) {
      await page.waitForTimeout(80)
      await page.keyboard.down('Enter')
    }
    await page.keyboard.up('Enter')
    await expect(primary(page)).toHaveText('End turn')
    expect(await eventTypes(page)).toContain('propertyPurchased')
    expect(await eventTypes(page)).not.toContain('turnEnded')
    await page.waitForTimeout(600)
    await page.keyboard.press('Enter')
    await expect.poll(() => eventTypes(page)).toContain('turnEnded')
  })
})

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`properties at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: { 1: 0, 3: 0 } } })

    test('building a house keeps the focus in the tab', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').tap()
      await page.locator('#mobile-tab-properties').tap()
      await page.locator('#mobile-properties-panel').getByRole('button', { name: /Build house/ }).first().focus()
      await page.keyboard.press('Enter')
      await expect.poll(() => eventTypes(page)).toContain('buildingChanged')
      await page.waitForTimeout(700)
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('#mobile-properties-panel')))).toBe(true)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(300)
      expect(await eventTypes(page)).not.toContain('diceRolled')
    })
  })
}

test.describe('a debt', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { playerCash: [40, 1500], playerPositions: [5, 0], dice: [1, 2], propertyOwners: { 1: 0, 3: 0, 6: 1, 8: 1, 9: 1 }, buildings: { 6: 'hotel', 8: 'hotel', 9: 'hotel' } } })

  test('"Properties" takes the focus to the tab it opens', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__start').tap()
    await primary(page).tap()
    const debt = page.locator('[data-game-sheet=debt]')
    await expect(debt).toBeVisible()
    await page.waitForTimeout(600)
    await debt.locator('.panel__debt-manage').focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[data-mobile-tab]')?.id)).toBe('mobile-properties-panel')
  })
})
