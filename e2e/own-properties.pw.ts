import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { cash: game.players.map((player: { cash: number }) => player.cash), mortgaged: game.mortgaged, buildings: game.buildings }
})

for (const [width, height] of [[390, 740], [320, 568], [844, 390], [1280, 800]] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100 })
    test('nobody plays for a computer, and the person sees what they own', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.locator('.setup__segmented').first().locator('label').last().click()
      await page.locator('.setup__start').click()
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { owners: { 1: 0, 3: 0, 5: 0, 6: 1, 8: 1, 9: 1, 15: 1 }, phase: 'endTurn', current: 0 })
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      await page.locator('.mobile-action-bar__pause').click()
      await page.locator('#mobile-tab-properties').click()
      const tab = page.locator('.panel__properties')
      await expect(tab.locator('[data-space-index="6"]')).toBeVisible()
      await expect(tab.locator('[data-space-index="15"]')).toBeAttached()
      await expect(tab.locator('[data-space-index="1"]')).toHaveCount(0)
      await expect(tab.getByRole('button').and(page.locator(':enabled'))).toHaveCount(0)
      expect(await tab.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      await page.screenshot({ path: `test-results/own-${width}.png` })
      expect(await read(page)).toEqual({ cash: [1500, 1500], mortgaged: [], buildings: {} })

      // The turn of the person brings the buttons back.
      await page.locator('.mobile-action-bar__pause').click()
      await expect(tab.getByRole('button').and(page.locator(':enabled')).first()).toBeVisible({ timeout: 15_000 })
      await expect(tab.locator('[data-space-index="6"]')).toBeVisible()
    })
  })
}
