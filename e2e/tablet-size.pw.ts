import { test, expect } from './fixtures'

const size = (selector: string) => Array.from(document.querySelectorAll(selector)).filter((element) => element.getClientRects().length > 0).map((element) => parseFloat(getComputedStyle(element).fontSize))

for (const { width, height, root } of [
  { width: 412, height: 915, root: 16 },
  { width: 673, height: 841, root: 16 },
  { width: 744, height: 1133, root: 20 },
  { width: 820, height: 1180, root: 22 },
  { width: 1080, height: 810, root: 18 },
]) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

    test('the text grows with the screen and every name still fits its space', async ({ game, page }) => {
      await game.startGame()
      expect((await page.evaluate(size, 'html'))[0]).toBeGreaterThanOrEqual(root)
      const cut = await page.locator('.board .space__name-phone').evaluateAll((names) => names.filter((name) => {
        const [text, space] = [name.getBoundingClientRect(), name.closest('.space')!.getBoundingClientRect()]
        return text.width > 0 && (text.left < space.left - 1 || text.right > space.right + 1 || text.top < space.top - 1 || text.bottom > space.bottom + 1)
      }).map((name) => name.textContent))
      expect(cut).toEqual([])
      if (width > 700) expect(Math.min(...await page.evaluate(size, '.board .space__name-phone'))).toBeGreaterThan(11)
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: `test-results/tablet-size-${width}.png` })
    })
  })
}

test.describe('with enlarged text', () => {
  test.use({ viewport: { width: 744, height: 1133 }, hasTouch: true, isMobile: true })

  test('the size chosen in the browser is never made smaller', async ({ game, page }) => {
    void game
    await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 26 } })
    await page.goto('/')
    expect((await page.evaluate(size, 'html'))[0]).toBeGreaterThanOrEqual(26)
  })
})
