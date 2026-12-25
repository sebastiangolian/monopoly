import { test, expect } from './fixtures'

const mobileViewports = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
]

for (const viewport of mobileViewports) {
  test(`mobile layout keeps the current turn action visible at ${viewport.width}x${viewport.height}`, async ({ game, page }) => {
    await page.setViewportSize(viewport)
    await game.startGame()

    const board = page.locator('.board')
    const center = page.locator('.board__center')
    const actionBar = page.locator('.mobile-action-bar')
    const roll = actionBar.getByRole('button', { name: 'Roll dice' })

    await expect(actionBar).toBeVisible()
    await expect(roll).toBeVisible()
    await expect(roll).toBeInViewport()
    await expect(actionBar.getByText('Alice', { exact: true })).toBeVisible()

    const metrics = await page.evaluate(() => {
      const boardElement = document.querySelector('.board')!
      const centerElement = document.querySelector('.board__center')!
      const bar = document.querySelector('.mobile-action-bar')!
      const boardRect = boardElement.getBoundingClientRect()
      const barRect = bar.getBoundingClientRect()
      const barStyle = getComputedStyle(bar)
      return {
        viewportWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        boardBottom: boardRect.bottom,
        actionBarTop: barRect.top,
        actionBarBottom: barRect.bottom,
        actionBarPaddingBottom: parseFloat(barStyle.paddingBottom),
        centerScrollHeight: centerElement.scrollHeight,
        centerClientHeight: centerElement.clientHeight,
        pageScrolls: document.documentElement.scrollHeight > window.innerHeight,
      }
    })

    expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth)
    expect(metrics.bodyWidth).toBeLessThanOrEqual(metrics.viewportWidth)
    expect(metrics.boardBottom).toBeLessThanOrEqual(metrics.actionBarTop)
    expect(metrics.actionBarBottom).toBeLessThanOrEqual(viewport.height)
    expect(metrics.actionBarPaddingBottom).toBeGreaterThan(0)
    expect(metrics.centerScrollHeight).toBeLessThanOrEqual(metrics.centerClientHeight + 1)
    expect(metrics.pageScrolls).toBe(false)
  })
}

for (const viewport of [
  { width: 1024, height: 1366, name: 'tablet' },
  { width: 1280, height: 900, name: 'desktop' },
]) {
  test(`${viewport.name} layout keeps the board, the action bar and the tabs apart on one screen`, async ({ game, page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await game.startGame()

    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!
    const [board, bar, tabs] = [await box('.board'), await box('.mobile-action-bar'), await box('.mobile-panel-tabs')]
    for (const [name, other] of [['action bar', bar], ['tabs', tabs]] as const) {
      const apart = viewport.width > viewport.height
        ? other.x >= board.x + board.width - 1
        : other.y >= board.y + board.height - 1
      expect(apart, `${name} ${JSON.stringify(other)} on the board ${JSON.stringify(board)}`).toBe(true)
      expect(other.y + other.height).toBeLessThanOrEqual(viewport.height)
      expect(other.x + other.width).toBeLessThanOrEqual(viewport.width)
    }
    expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)).toBe(false)
  })
}
