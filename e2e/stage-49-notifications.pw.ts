import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Stage 49: the notification shows the latest event instead of replaying a backlog, so after
// every action it belongs to that action (never more than one action behind).

const notification = (page: Page) => page.locator('.game-notification')

async function expectNotification(page: Page, expected: RegExp, step: string) {
  await expect(notification(page), `${step}: notification should be visible`).toBeVisible({ timeout: 8_000 })
  const text = await notification(page).innerText()
  expect(text, `${step}: notification shows "${text}"`).toMatch(expected)
}

test.describe('Stage 49 notifications keep pace with the game', () => {
  // Every roll is 1 + 2: each player lands on a new unowned space or pays rent.
  test.use({ e2eConfig: { dice: Array.from({ length: 40 }, (_, index) => (index % 2 === 0 ? 1 : 2)) } })

  test('five quick turns: the notification always describes the latest action', async ({ game, page }) => {
    await game.startGame({ players: ['Ann', 'Bob'] })
    const names = ['Ann', 'Bob']

    for (let turn = 0; turn < 5; turn++) {
      const player = names[turn % 2]
      const next = names[(turn + 1) % 2]
      await game.roll()
      await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })

      const buyDialog = page.getByRole('dialog', { name: 'Buy property' })
      if (await buyDialog.isVisible()) {
        await game.buy()
        await expectNotification(page, new RegExp(`^${player} bought`), `turn ${turn + 1} buy`)
      }

      // End the turn at once, without waiting for the purchase notification to time out.
      await game.endTurn()
      await expectNotification(page, new RegExp(`Turn ended\\. ${next} is next\\.`), `turn ${turn + 1} end`)
    }
  })

  test('tapping the notification dismisses it', async ({ game, page }) => {
    await game.startGame({ players: ['Ann', 'Bob'] })
    await game.roll()
    await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
    await game.buy()
    await expect(notification(page)).toBeVisible()
    await notification(page).click()
    await expect(notification(page)).toHaveCount(0)
    // The live region stays in the page for the next announcement.
    await expect(page.locator('[role="status"][aria-live="polite"][aria-atomic="true"].sr-only')).toHaveCount(1)
  })
})

test.describe('notification placement', () => {
  // Every roll is 2 + 3: the first player lands on Reading Railroad and can buy it.
  test.use({ e2eConfig: { dice: Array.from({ length: 12 }, (_, index) => (index % 2 === 0 ? 2 : 3)) } })

test('the notification covers neither the title nor the board controls nor the panel', async ({ game, page }) => {
  // Leaving the page saves the game, so drop the save on every load to start fresh per viewport.
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await game.startGame({ players: ['Ann', 'Bob'] })
    await game.roll()
    await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
    await game.buy()
    await expect(notification(page)).toBeVisible()
    const toast = (await notification(page).boundingBox())!
    for (const selector of ['.header__title', '.player-hud', '.mobile-panel-tabs', '.mobile-action-bar', '.phone-status__dice']) {
      const target = page.locator(selector).first()
      if (!(await target.isVisible())) continue
      const box = (await target.boundingBox())!
      const overlaps = toast.x < box.x + box.width && box.x < toast.x + toast.width &&
        toast.y < box.y + box.height && box.y < toast.y + toast.height
      expect(overlaps, `${viewport.width}x${viewport.height}: notification ${JSON.stringify(toast)} overlaps ${selector} ${JSON.stringify(box)}`).toBe(false)
    }
  }
})
})
