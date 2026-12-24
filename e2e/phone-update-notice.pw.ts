import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// A new version is announced in the middle of a game: one low row upright, a card above the action
// bar sideways. The markup is what PwaUpdateNotice renders; a real update needs a second deployment.

const show = (page: Page, failed: boolean) => page.evaluate((error) => {
  document.querySelector('.pwa-update')?.remove()
  const notice = document.createElement('aside')
  notice.className = 'pwa-update'
  notice.innerHTML = `<p role="status">A new version of the application is available.</p>${error ? '<p role="alert">The update was not applied because the game could not be saved. Updating without saving returns the game to the last save.</p>' : ''}<button type="button">Reload now</button>${error ? '<button type="button" class="pwa-update__anyway">Update anyway</button>' : ''}`
  document.querySelector('.header')!.after(notice)
}, failed)

for (const viewport of [{ width: 390, height: 664 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })
    test('the notice leaves the game playable and its buttons free', async ({ page }) => {
      await page.goto('/')
      for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
      await page.locator('.setup__start').tap()
      const board = () => page.locator('.board').evaluate((element) => element.getBoundingClientRect().height)
      const before = await board()
      for (const failed of [false, true]) {
        await show(page, failed)
        const free = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.pwa-update button, .mobile-action-bar__actions > button, .header__settings-button')).filter((button) => {
          const box = button.getBoundingClientRect()
          return !button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)) || box.height < 44
        }).map((button) => button.textContent))
        expect(free, `covered or small buttons (failed: ${failed})`).toEqual([])
        if (!failed) expect(before - await board(), 'height taken from the board').toBeLessThanOrEqual(56)
      }
      const cards = await page.evaluate(() => {
        const notice = document.querySelector('.pwa-update')!
        notice.querySelectorAll('[role="alert"], .pwa-update__anyway').forEach((part) => part.remove())
        const top = notice.getBoundingClientRect()
        return Array.from(document.querySelectorAll('.player-hud__card')).filter((card) => {
          const box = card.getBoundingClientRect()
          return Math.min(box.bottom, top.bottom) - Math.max(box.top, top.top) > 1 && Math.min(box.right, top.right) - Math.max(box.left, top.left) > 1
        }).length
      })
      expect(cards, 'players hidden by the notice').toBe(0)
    })
  })
}
