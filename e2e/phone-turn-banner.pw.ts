import { test, expect } from './fixtures'

// When the phone goes to the next player, a ribbon in their colour says whose turn it is.

test.use({ hasTouch: true, isMobile: true })

for (const viewport of [{ width: 412, height: 780 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: { dice: [1, 3, 1, 3] } })
    test('the next player is announced without covering the dice, then the table is free again', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      const action = page.locator('.mobile-action-bar__actions > button').first()
      await action.tap()
      await expect(page.locator('.game-notification')).toContainText('in income tax')
      await action.tap()

      const banner = page.locator('.turn-banner')
      await expect(banner).toHaveAttribute('data-player-number', '2')
      await expect(page.locator('.game-notification[role="status"] > .sr-only')).toContainText('Turn ended')
      const layout = await page.evaluate(() => {
        const ribbon = document.querySelector('.turn-banner')!.getBoundingClientRect()
        const centre = document.querySelector('.board__center')!.getBoundingClientRect()
        return {
          dice: Math.round(document.querySelector('.phone-status__dice')!.getBoundingClientRect().top - ribbon.bottom),
          inside: ribbon.left >= centre.left && ribbon.right <= centre.right && ribbon.top >= centre.top,
        }
      })
      expect(layout.dice, JSON.stringify(layout)).toBeGreaterThanOrEqual(0)
      expect(layout.inside, JSON.stringify(layout)).toBe(true)
      await expect(banner).toHaveCount(0, { timeout: 4_000 })
    })

    test('the dice work at once, also while the ribbon is there', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      const action = page.locator('.mobile-action-bar__actions > button').first()
      await action.tap()
      await expect(page.locator('.game-notification')).toContainText('in income tax')
      await action.tap()
      await expect(page.locator('.turn-banner')).toBeVisible()
      await page.locator('.phone-status__roll').tap()
      await expect(page.locator('.game-notification')).toContainText('in income tax')
      await expect(page.locator('.turn-banner')).toHaveCount(0)
    })
  })
}

for (const [width, height, textSize] of [[390, 740, 16], [360, 640, 24], [280, 653, 24], [390, 740, 24], [844, 390, 24], [667, 375, 16], [1280, 800, 24]] as const) {
  test.describe(`names at ${width}x${height} ${textSize}`, () => {
    test.use({ viewport: { width, height }, isMobile: width < 1100, e2eConfig: { dice: [1, 3, 1, 3, 1, 3] } })
    test('the ribbon shows the whole name', async ({ game, page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.locator('.setup__add-player').click()
      // The longest name there is, and one long word.
      for (const [seat, name] of ['Player 1', 'Aleksandra Konstancj', 'Wielkopolanka'].entries()) await page.locator('.setup__player-name').nth(seat).fill(name)
      await page.locator('.setup__start').click()
      const act = page.locator('.mobile-action-bar__actions > button').first()
      for (let turn = 0; turn < 2; turn++) {
        await expect(act).toHaveText('Roll dice')
        await act.click()
        await expect(act).toHaveText('End turn')
        await act.click()
        const banner = page.locator('.turn-banner')
        await expect(banner).toHaveAttribute('data-player-number', String(turn + 2))
        await page.screenshot({ path: `test-results/ribbon-${width}-${textSize}-${turn}.png` })
        expect(await banner.evaluate((ribbon) => {
          const name = ribbon.querySelector('strong')!, box = ribbon.getBoundingClientRect(), text = name.getBoundingClientRect()
          const centre = document.querySelector('.board__center')!.getBoundingClientRect()
          return { cut: name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1 || text.right > box.right, outside: box.top < centre.top - 1 || box.right > centre.right + 1 || box.left < centre.left - 1 }
        })).toEqual({ cut: false, outside: false })
      }
    })
  })
}
