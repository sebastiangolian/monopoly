import { test, expect } from './fixtures'

const KEY = 'monopoly.game.save'

for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test(`a long log opens its earlier entries in steps at ${viewport.width}x${viewport.height}`, async ({ game, page }) => {
    await page.setViewportSize(viewport)
    await game.startGame({ players: ['Alice', 'Bob'] })
    const save = await page.evaluate((key) => {
      const stored = JSON.parse(localStorage.getItem(key)!)
      const events = stored.game.events
      while (events.length < 250) events.push({ id: events.length + 1, turn: events.length, actorId: 0, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' })
      return JSON.stringify(stored)
    }, KEY)
    await page.addInitScript(([key, value]) => {
      if (sessionStorage.getItem('changed')) return
      sessionStorage.setItem('changed', '1')
      localStorage.setItem(key, value)
    }, [KEY, save])
    await page.reload()
    await page.getByRole('button', { name: 'Resume game' }).click()
    await page.getByRole('tab', { name: 'Log' }).click()
    const entries = page.locator('.game-log__entry')
    const earlier = page.locator('.game-log__earlier button')
    await expect(entries).toHaveCount(100)
    await expect(earlier).toHaveText('Show earlier events (150)')
    await earlier.scrollIntoViewIfNeeded()
    await expect(earlier).toBeInViewport({ ratio: 1 })
    await earlier.click()
    await expect(entries).toHaveCount(200)
    await expect(entries.nth(100), 'reading goes on at the first added entry').toBeFocused()
    await earlier.click()
    await expect(entries).toHaveCount(250)
    await expect(earlier).toHaveCount(0)
    await expect(entries.nth(200)).toBeFocused()
    await expect(entries.last()).toContainText('#1')
  })
}
