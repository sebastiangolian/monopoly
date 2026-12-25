import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// A full storage used to go unnoticed until the game was gone.

const blockSaves = (page: Page) => page.addInitScript(() => {
  const setItem = Storage.prototype.setItem
  Object.defineProperty(window, 'storageFull', { value: true, writable: true })
  Storage.prototype.setItem = function (key: string, value: string) {
    if ((window as unknown as { storageFull: boolean }).storageFull && key === 'monopoly.game.save') throw new DOMException('full', 'QuotaExceededError')
    setItem.call(this, key, value)
  }
})

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 740 }, { width: 568, height: 320 }, { width: 640, height: 360 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: viewport.width < 1000, e2eConfig: { dice: [1, 3, 1, 3] } })

    for (const language of ['en', 'pl', 'es']) {
      test(`says that the game is not being saved (${language})`, async ({ page }) => {
        await blockSaves(page)
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), language)
        await page.goto('/')
        await page.locator('.setup__start').click()
        const notice = page.locator('.save-failure')
        await expect(notice.getByRole('alert')).toBeInViewport({ ratio: 1 })
        // For a moment the button that appears where Start was tapped takes no tap.
        await expect(page.locator('[data-settling]')).toHaveCount(0)
        const covered = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.save-failure button, .mobile-action-bar__actions > button, .header__settings-button'))
          .filter((button) => button.checkVisibility())
          .filter((button) => {
            const box = button.getBoundingClientRect()
            return !button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
          }).map((button) => button.textContent))
        expect(covered).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        const hiddenCash = await page.evaluate(() => {
          const box = document.querySelector('.save-failure')!.getBoundingClientRect()
          return Array.from(document.querySelectorAll('.player-hud__card')).filter((card) => {
            const own = card.getBoundingClientRect()
            return Math.min(own.bottom, box.bottom) - Math.max(own.top, box.top) > 1 && Math.min(own.right, box.right) - Math.max(own.left, box.left) > 1
          }).length
        })
        expect(hiddenCash, 'players hidden by the notice').toBe(0)
        await notice.getByRole('button').click()
        await expect(notice).toHaveCount(0)
      })
    }
  })
}

test.describe('later in the game', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3, 1, 3] } })

  test('the notice goes away when saving works again', async ({ page }) => {
    await blockSaves(page)
    await page.goto('/')
    await page.locator('.setup__start').tap()
    await expect(page.locator('.save-failure')).toBeVisible()
    await page.evaluate(() => { (window as unknown as { storageFull: boolean }).storageFull = false })
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await expect(page.locator('.save-failure')).toHaveCount(0)
  })

  test('the notice comes back for the next game', async ({ page }) => {
    await blockSaves(page)
    await page.goto('/')
    await page.locator('.setup__start').tap()
    await page.locator('.save-failure').getByRole('button').tap()
    await expect(page.locator('.save-failure')).toHaveCount(0)
    await page.locator('.header__settings-button').tap()
    await page.locator('.header__restart').tap()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete this game' }).tap()
    await page.locator('.setup__start').tap()
    await expect(page.locator('.save-failure')).toBeVisible()
  })
})
