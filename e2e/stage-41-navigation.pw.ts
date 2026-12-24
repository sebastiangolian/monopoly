import { test, expect } from './fixtures'

const desktop = { width: 1440, height: 900 }

test.describe('Stage 41 desktop game navigation', () => {
  test.use({ viewport: desktop })

  test('switches between Game, Players, Properties and Log without losing the board or turn', async ({ game, page }) => {
    await game.startGame()
    const tabs = page.getByRole('tablist', { name: 'Game panel navigation' })
    await expect(tabs).toBeVisible()
    const board = page.locator('.board-viewport')
    const sidePanel = page.locator('.game-layout__panel')
    const boardBounds = await board.boundingBox()
    const panelBounds = await sidePanel.boundingBox()
    expect(boardBounds).not.toBeNull()
    expect(panelBounds).not.toBeNull()
    expect(boardBounds!.x + boardBounds!.width).toBeLessThanOrEqual(panelBounds!.x)

    await tabs.getByRole('tab', { name: 'Players' }).click()
    await expect(page.locator('#mobile-players-panel')).toBeVisible()
    await expect(page.locator('#mobile-players-panel')).toContainText('Alice')
    await expect(page.locator('#mobile-players-panel')).toContainText('Bob')

    await tabs.getByRole('tab', { name: 'Properties' }).click()
    await expect(page.locator('#mobile-properties-panel')).toBeVisible()
    await expect(page.locator('#mobile-properties-panel')).toContainText('Manage properties')

    await tabs.getByRole('tab', { name: 'Log' }).click()
    await expect(page.locator('#mobile-log-panel')).toBeVisible()
    await expect(page.locator('#mobile-log-panel')).toContainText('Game log')

    await tabs.getByRole('tab', { name: 'Game', exact: true }).click()
    await expect(page.locator('#mobile-game-panel')).toBeVisible()
    await expect(page.locator('.board-center-actions')).toBeVisible()
    await expect(page.locator('.board-center-actions').getByRole('button', { name: 'Roll dice' })).toBeVisible()
  })

  test('opens the existing trade sheet from navigation and keeps its form available', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.panel__navigation-actions').getByRole('button', { name: 'Propose trade' }).click()

    const trade = page.locator('[data-game-sheet="trade-create"]')
    await expect(trade).toBeVisible()
    await expect(trade).toHaveAttribute('role', 'dialog')
    await expect(trade.getByRole('heading', { name: 'Propose trade' })).toBeVisible()
    await expect(trade.getByRole('radiogroup', { name: 'Trade with' })).toBeVisible()
  })

  test('opens the existing restart confirmation from the Settings menu and restores focus on cancel', async ({ game, page }) => {
    await game.startGame()
    // Stage 56: Restart moved from the panel navigation into the header's Settings menu.
    const settings = page.getByRole('button', { name: 'Settings' })
    await settings.click()
    await page.getByRole('button', { name: 'Restart' }).click()

    const confirmation = page.getByRole('alertdialog')
    await expect(confirmation).toBeVisible()
    await confirmation.getByRole('button', { name: 'Cancel' }).click()
    await expect(confirmation).toHaveCount(0)
    await expect(settings).toBeFocused()
  })

  test('keeps desktop navigation usable by keyboard', async ({ game, page }) => {
    await game.startGame()
    const players = page.getByRole('tab', { name: 'Players' })
    await players.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: 'Properties' })).toBeFocused()
    await page.keyboard.press('End')
    await expect(page.getByRole('tab', { name: 'Log' })).toBeFocused()
    await page.keyboard.press('Home')
    await expect(page.getByRole('tab', { name: 'Game', exact: true })).toBeFocused()
  })
})


test.describe('Stage 41 phone navigation compatibility', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('retains the established four mobile tabs and existing trade entry point', async ({ game, page }) => {
    await game.startGame()
    const tabs = page.getByRole('tablist', { name: 'Game panel navigation' })
    await expect(tabs).toBeVisible()
    await expect(tabs.getByRole('tab')).toHaveCount(4)
    await expect(tabs.getByRole('tab', { name: 'Game', exact: true })).toHaveAttribute('aria-selected', 'true')

    await tabs.getByRole('tab', { name: 'Players' }).click()
    await expect(page.locator('#mobile-players-panel')).toBeVisible()
    await tabs.getByRole('tab', { name: 'Game', exact: true }).click()
    await expect(page.locator('.mobile-action-bar__trade')).toBeVisible()
    await page.locator('.mobile-action-bar__trade').click()
    await expect(page.locator('[data-game-sheet="trade-create"]')).toBeVisible()
  })
})


test.describe('Stage 41 navigation state and restored games', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [2, 3, 2, 3] } })

  test('keeps Players and Log panels in sync when the active turn changes', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.buy()
    await game.endTurn()

    await page.getByRole('tab', { name: 'Players' }).click()
    const players = page.locator('#mobile-players-panel')
    await expect(players.getByRole('listitem').filter({ hasText: 'Bob' })).toHaveAttribute('aria-current', 'true')
    await expect(players).toContainText('Reading Railroad')

    await page.getByRole('tab', { name: 'Log' }).click()
    await expect(page.locator('#mobile-log-panel')).toContainText('Alice bought Reading Railroad')
  })

  test('restores a saved game and keeps navigation panels functional', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.buy()
    await expect(page.locator('#mobile-game-panel')).toBeVisible()
    await page.waitForFunction(() => localStorage.getItem('monopoly.game.save') !== null)

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Saved game found' })).toBeVisible()
    await page.getByRole('button', { name: 'Resume game' }).click()

    await page.getByRole('tab', { name: 'Players' }).click()
    await expect(page.locator('#mobile-players-panel')).toContainText('Alice')
    await expect(page.locator('#mobile-players-panel')).toContainText('Reading Railroad')
    await page.getByRole('tab', { name: 'Properties' }).click()
    await expect(page.locator('#mobile-properties-panel')).toContainText('Reading Railroad')
    await page.getByRole('tab', { name: 'Log' }).click()
    await expect(page.locator('#mobile-log-panel')).toContainText('bought Reading Railroad')
  })
})

test.describe('Stage 41 touch navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('switches navigation panels with touch and preserves the board-centre action', async ({ game, page }) => {
    await game.startGame()
    const playersTab = page.getByRole('tab', { name: 'Players' })
    const propertiesTab = page.getByRole('tab', { name: 'Properties' })
    const gameTab = page.getByRole('tab', { name: 'Game', exact: true })

    await playersTab.tap()
    await expect(playersTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('#mobile-players-panel')).toBeVisible()
    await propertiesTab.tap()
    await expect(propertiesTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('#mobile-properties-panel')).toBeVisible()
    await gameTab.tap()
    await expect(gameTab).toHaveAttribute('aria-selected', 'true')
    // On a phone the turn action is in the fixed action bar (as in the other phone scenarios).
    await expect(page.locator('.mobile-action-bar').getByRole('button', { name: 'Roll dice' })).toBeVisible()
  })
})
