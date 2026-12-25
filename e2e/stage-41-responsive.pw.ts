import { test, expect } from './fixtures'

test.describe('Stage 41 responsive desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('keeps the board dominant beside a navigable side panel without horizontal overflow', async ({ game, page }) => {
    await game.startGame()
    const board = page.locator('.board-viewport')
    const panel = page.locator('.game-layout__panel')
    await expect(board).toBeVisible()
    await expect(panel).toBeVisible()
    await expect(page.getByRole('tablist', { name: 'Game panel navigation' })).toBeVisible()
    const boardBox = await board.boundingBox()
    const panelBox = await panel.boundingBox()
    expect(boardBox).not.toBeNull()
    expect(panelBox).not.toBeNull()
    expect(boardBox!.x + boardBox!.width).toBeLessThanOrEqual(panelBox!.x)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440)
  })
})

test.describe('Stage 41 responsive large tablet portrait', () => {
  test.use({ viewport: { width: 1024, height: 1366 } })

  test('keeps board actions visible and secondary panels reachable below the board', async ({ game, page }) => {
    await game.startGame()
    await expect(page.locator('.board-viewport')).toBeVisible()
    await expect(page.locator('.mobile-action-bar').getByRole('button', { name: 'Roll dice' })).toBeInViewport({ ratio: 1 })
    const tabs = page.getByRole('tablist', { name: 'Game panel navigation' })
    await expect(tabs).toBeVisible()
    await tabs.getByRole('tab', { name: 'Players' }).click()
    await expect(page.locator('#mobile-players-panel')).toBeVisible()
    await expect(page.locator('#mobile-players-panel')).toContainText('Alice')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024)
  })
})

test.describe('Stage 41 responsive phone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('preserves the compact board, four touch tabs and fixed primary action bar', async ({ game, page }) => {
    await game.startGame()
    await expect(page.locator('.board-viewport')).toBeVisible()
    const tabs = page.getByRole('tablist', { name: 'Game panel navigation' })
    await expect(tabs).toBeVisible()
    await expect(tabs.getByRole('tab')).toHaveCount(4)
    for (const tab of await tabs.getByRole('tab').all()) {
      const box = await tab.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.height).toBeGreaterThanOrEqual(44)
    }
    await expect(page.locator('.mobile-action-bar')).toBeVisible()
    await expect(page.locator('.mobile-action-bar').getByRole('button', { name: 'Roll dice' })).toBeVisible()
    await tabs.getByRole('tab', { name: 'Log' }).tap()
    await expect(page.locator('#mobile-log-panel')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test.describe('Stage 41 responsive phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 } })

  test('places the board on the left and active panel on the right without page scrolling', async ({ game, page }) => {
    await game.startGame()
    const board = page.locator('.board-viewport')
    const panel = page.locator('.game-layout__panel')
    await expect(board).toBeVisible()
    await expect(panel).toBeVisible()
    const boardBox = await board.boundingBox()
    const panelBox = await panel.boundingBox()
    expect(boardBox).not.toBeNull()
    expect(panelBox).not.toBeNull()
    expect(boardBox!.x + boardBox!.width).toBeLessThanOrEqual(panelBox!.x)
    await expect(page.getByRole('tablist', { name: 'Game panel navigation' })).toBeVisible()
    await expect(page.locator('.mobile-action-bar').getByRole('button', { name: 'Roll dice' })).toBeInViewport({ ratio: 1 })
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    }))
    expect(dimensions.width).toBeLessThanOrEqual(dimensions.viewportWidth)
    expect(dimensions.height).toBeLessThanOrEqual(dimensions.viewportHeight)
  })
})
