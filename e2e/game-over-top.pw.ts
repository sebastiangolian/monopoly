import { test, expect } from './fixtures'

for (const viewport of [{ width: 1280, height: 800 }, { width: 1100, height: 600 }, { width: 1920, height: 1080 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    // The last two rounds of ten: enough for the net worth chart, so the window is longer than the screen.
    test.use({ viewport, e2eConfig: { round: 9, dice: [1, 3, 1, 3, 1, 5, 1, 5], playerCash: [900, 1500] } })

    test('the end of a game opens at the winner, with New game in view', async ({ game, page }) => {
      void game
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.locator('input[name="game-length"][value="rounds"]').check()
      await page.locator('input[name="round-limit"][value="10"]').check()
      await page.locator('.setup__start').click()
      for (let turn = 0; turn < 4; turn++) {
        await page.getByRole('button', { name: 'Roll dice' }).click()
        await page.getByRole('button', { name: 'End turn' }).click()
      }
      const dialog = page.locator('.panel__game-over')
      const newGame = dialog.getByRole('button', { name: 'New game' })
      await expect(dialog.locator('.net-worth-chart')).toHaveCount(1)
      await expect(newGame).toBeFocused()
      expect(await dialog.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
      expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0)
      await expect(dialog.getByRole('heading', { name: 'Game over' })).toBeInViewport({ ratio: 1 })
      await expect(newGame).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: `test-results/game-over-top-${viewport.width}.png` })
      // At the end of the window the button covers nothing.
      await dialog.evaluate((element) => { element.scrollTop = element.scrollHeight })
      const last = (await dialog.locator('.panel__statistics').last().boundingBox())!
      const button = (await newGame.boundingBox())!
      expect(button.y >= last.y + last.height || button.y + button.height <= last.y || button.x >= last.x + last.width).toBe(true)
      await page.screenshot({ path: `test-results/game-over-end-${viewport.width}.png` })
      // Names and amounts stay close together, and the place does not touch the piece beside it.
      const table = (await dialog.locator('.panel__standings').first().boundingBox())!
      const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
      expect(table.width / rem).toBeLessThanOrEqual(viewport.width > 1280 ? 48.1 : 69)
      expect(Math.abs(table.x + table.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(12)
      const gap = await dialog.locator('.panel__standings td').first().evaluate((cell) => {
        const range = document.createRange()
        range.selectNode(cell.firstChild!)
        return cell.querySelector('.panel__standings-token')!.getBoundingClientRect().left - range.getBoundingClientRect().right
      })
      expect(gap).toBeGreaterThanOrEqual(5)
    })
  })
}
