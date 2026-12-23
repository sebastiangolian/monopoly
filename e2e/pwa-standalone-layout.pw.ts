import { test, expect } from './fixtures'

test('standalone-ready portrait layout keeps safe-area spacing and theme colors', async ({ game, page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await game.startGame()

  const metrics = await page.evaluate(() => {
    const app = document.querySelector('.app')!
    const actionBar = document.querySelector('.mobile-action-bar')!
    const appStyle = getComputedStyle(app)
    const barStyle = getComputedStyle(actionBar)
    const bar = actionBar.getBoundingClientRect()
    return {
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      viewportHeight: document.documentElement.clientHeight,
      documentHeight: document.documentElement.scrollHeight,
      appBackground: appStyle.backgroundColor,
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      rootBackground: getComputedStyle(document.documentElement).backgroundColor,
      topInsetPadding: parseFloat(appStyle.paddingTop),
      bottomActionPadding: parseFloat(barStyle.paddingBottom),
      actionBarBottom: bar.bottom,
      scrollY: window.scrollY,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    }
  })

  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth)
  expect(metrics.topInsetPadding).toBeGreaterThanOrEqual(0)
  expect(metrics.bottomActionPadding).toBeGreaterThan(0)
  expect(metrics.actionBarBottom).toBeLessThanOrEqual(metrics.viewportHeight)
  expect(metrics.appBackground).toBe('rgba(0, 0, 0, 0)')
  expect(metrics.bodyBackground).toBe('rgb(11, 110, 79)')
  expect(metrics.rootBackground).toBe('rgb(11, 110, 79)')
  expect(metrics.themeColor).toBe('#0b6e4f')
  expect(metrics.scrollY).toBe(0)
})

test('standalone-ready landscape layout keeps the board and panel in the safe viewport', async ({ game, page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await game.startGame()

  const metrics = await page.evaluate(() => {
    const board = document.querySelector('.board')!.getBoundingClientRect()
    const panel = document.querySelector('.game-layout__panel')!.getBoundingClientRect()
    const app = document.querySelector('.app')!
    const style = getComputedStyle(app)
    return {
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      viewportHeight: document.documentElement.clientHeight,
      documentHeight: document.documentElement.scrollHeight,
      boardRight: board.right,
      panelLeft: panel.left,
      panelRight: panel.right,
      appTopInset: parseFloat(style.paddingTop),
      appBottomInset: parseFloat(style.paddingBottom),
      overflow: style.overflow,
      scrollY: window.scrollY,
    }
  })

  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth)
  expect(metrics.documentHeight).toBeLessThanOrEqual(metrics.viewportHeight)
  expect(metrics.panelLeft).toBeGreaterThanOrEqual(metrics.boardRight - 1)
  expect(metrics.panelRight).toBeLessThanOrEqual(metrics.viewportWidth)
  expect(metrics.appTopInset).toBeGreaterThanOrEqual(0)
  expect(metrics.appBottomInset).toBeGreaterThanOrEqual(0)
  expect(metrics.overflow).toBe('hidden')
  expect(metrics.scrollY).toBe(0)
  await expect(page.locator('.game-layout__panel')).toBeVisible()
})

test('short narrow phone keeps the board clear of the fixed action bar', async ({ game, page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await game.startGame()

  const metrics = await page.evaluate(() => {
    const viewport = document.querySelector('.game-layout > .board-viewport')!.getBoundingClientRect()
    const board = document.querySelector('.game-layout .board')!.getBoundingClientRect()
    const actionBar = document.querySelector('.mobile-action-bar')!.getBoundingClientRect()
    return {
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight,
      boardWidth: board.width,
      boardBottom: board.bottom,
      actionBarTop: actionBar.top,
      actionBarBottom: actionBar.bottom,
      documentWidth: document.documentElement.scrollWidth,
    }
  })

  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth)
  // The zoom controls no longer take a row above the board, so it can use the full width.
  expect(metrics.boardWidth).toBeGreaterThanOrEqual(340)
  expect(metrics.boardBottom).toBeLessThanOrEqual(metrics.actionBarTop)
  expect(metrics.actionBarBottom).toBeLessThanOrEqual(metrics.viewportHeight)
})
