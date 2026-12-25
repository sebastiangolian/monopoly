import { test, expect } from './fixtures'

// Some browsers make the page shorter while the on-screen keyboard is open. The name being typed was
// then under the button that starts the game.

for (const { width, height, left } of [{ width: 390, height: 740, left: 360 }, { width: 360, height: 640, left: 330 }, { width: 844, height: 390, left: 190 }]) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    test('the name being typed stays in view above the keyboard', async ({ page }) => {
      await page.goto('/')
      await page.locator('.setup__add-player').tap()
      const name = page.locator('.setup__player-name').nth(2)
      await name.tap()
      await page.setViewportSize({ width, height: left })
      await page.keyboard.type('X')
      await expect(name).toHaveValue(/X/)
      await expect.poll(() => name.evaluate((input) => {
        const box = input.getBoundingClientRect()
        return [box.top + 2, box.bottom - 2].every((y) => document.elementFromPoint(box.left + box.width / 2, y) === input)
      })).toBe(true)
      await page.setViewportSize({ width, height })
      await expect(page.locator('.setup__start')).toBeInViewport({ ratio: 1 })
    })
  })
}
