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

test.describe('an open tab on its side', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: { 1: 0, 3: 0, 6: 0, 8: 0, 9: 0, 39: 0 } } })

  test('scrolls its last buttons out from under the notice', async ({ game, page }) => {
    await game.startGame()
    await show(page, false)
    await page.locator('#mobile-tab-properties').tap()
    const last = page.locator('.panel__property-item').last().locator('button').filter({ visible: true }).last()
    await last.scrollIntoViewIfNeeded()
    await page.locator('#mobile-properties-panel').evaluate((panel) => { panel.scrollTop = panel.scrollHeight })
    const covered = await last.evaluate((button) => {
      const box = button.getBoundingClientRect()
      return !button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
    })
    expect(covered).toBe(false)
  })
})

test('the news about a finished update leaves the screen by itself', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.evaluate(() => sessionStorage.setItem('monopoly:pwa-updated', '1'))
  await page.reload()
  const notice = page.locator('.pwa-update')
  await expect(notice).toContainText('Monopoly updated to v')
  await page.clock.runFor(9_000)
  await expect(notice).toHaveCount(0)
})
