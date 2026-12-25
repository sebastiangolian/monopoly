import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

const KEY = 'monopoly.game.save'

/** Changes the stored game while the app is closed, so the app cannot write it back on leaving. */
async function changeSave(page: Page, change: 'cut' | 'unknown event') {
  const raw = (await page.evaluate((key) => localStorage.getItem(key), KEY))!
  let next = raw.slice(0, raw.length / 2)
  if (change === 'unknown event') {
    const save = JSON.parse(raw)
    save.game.events.push({ id: save.game.events.length + 1, turn: 1, actorId: 0, type: 'fromANewerVersion' })
    next = JSON.stringify(save)
  }
  await page.addInitScript(([key, value]) => {
    if (sessionStorage.getItem('changed')) return
    sessionStorage.setItem('changed', '1')
    localStorage.setItem(key, value)
  }, [KEY, next])
  await page.reload()
}

for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: viewport.width < 1000, e2eConfig: { playerCash: [820, 1430], propertyOwners: { 1: 0, 3: 0 } } })

    test('a log entry the app does not know does not cost the game', async ({ game, page }) => {
      await game.startGame({ players: ['Alice', 'Bob'] })
      await changeSave(page, 'unknown event')
      await expect(page.locator('.saved-game')).toContainText('Alice')
      await page.getByRole('button', { name: 'Resume' }).click()
      await expect(page.locator('.board')).toBeVisible()
      const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).game, KEY)
      expect(save.players.map((player: { cash: number }) => player.cash)).toEqual([820, 1430])
      expect(save.events).toEqual([])
    })

    test('the message about a damaged save keeps off the edge of the screen', async ({ game, page }) => {
      await game.startGame({ players: ['Alice', 'Bob'] })
      await changeSave(page, 'cut')
      const message = page.locator('.setup__message')
      await expect(message).toContainText('damaged')
      const left = await message.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element)
        return range.getBoundingClientRect().left
      })
      expect(left).toBeGreaterThanOrEqual(8)
    })
  })
}
