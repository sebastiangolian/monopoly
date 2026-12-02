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
        actionBarPosition: barStyle.position,
        actionBarPaddingBottom: parseFloat(barStyle.paddingBottom),
        centerScrollHeight: centerElement.scrollHeight,
        centerClientHeight: centerElement.clientHeight,
        pageScrollY: window.scrollY,
      }
    })

    expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth)
    expect(metrics.bodyWidth).toBeLessThanOrEqual(metrics.viewportWidth)
    expect(metrics.boardBottom).toBeLessThanOrEqual(metrics.actionBarTop)
    expect(metrics.actionBarPosition).toBe('fixed')
    expect(metrics.actionBarBottom).toBeLessThanOrEqual(viewport.height)
    expect(metrics.actionBarPaddingBottom).toBeGreaterThan(0)
    expect(metrics.centerScrollHeight).toBeLessThanOrEqual(metrics.centerClientHeight + 1)
    expect(metrics.pageScrollY).toBe(0)
  })
}

for (const viewport of [
  { width: 768, height: 1024, name: 'tablet' },
  { width: 1280, height: 900, name: 'desktop' },
]) {
  test(`${viewport.name} layout preserves the centered panel and hides the mobile action bar`, async ({ game, page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await game.startGame()

    await expect(page.locator('.mobile-action-bar')).toBeHidden()
    const layout = await page.locator('.game-layout__panel').evaluate((element) => ({
      position: getComputedStyle(element).position,
      board: document.querySelector('.board')!.getBoundingClientRect().toJSON(),
      panel: element.getBoundingClientRect().toJSON(),
    }))
    expect(layout.position).toBe('absolute')
    expect(layout.panel.left).toBeGreaterThan(layout.board.left)
    expect(layout.panel.right).toBeLessThan(layout.board.right)
    expect(layout.panel.top).toBeGreaterThan(layout.board.top)
    expect(layout.panel.bottom).toBeLessThan(layout.board.bottom)
  })
}
