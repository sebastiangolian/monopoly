import { test, expect } from './fixtures'

// On a phone a card that sends the piece on is read while the piece still stands on the card space.

test.use({ e2eConfig: { dice: [3, 4, 3, 4], cardOrder: { chance: [0, 1, 2] } } })

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('the piece waits on Chance until the player goes on', async ({ game, page }) => {
      await game.startGame()
      const piece = (space: number) => page.locator('.board .space').nth(space).locator('.token[data-player-number="1"]')
      const card = page.locator('.card-draw')
      await page.locator('.mobile-action-bar__actions > button').first().tap()
      await expect(card).toBeVisible({ timeout: 8_000 })
      await expect(card).toHaveCount(1)
      await expect(card).toContainText('Advance to GO')
      await page.waitForTimeout(1_800)
      await expect(piece(7), 'still on Chance').toHaveCount(1)
      await expect(page.locator('.player-hud__cash').first()).toContainText('$1,500')

      await card.getByRole('button', { name: 'Continue' }).tap()
      await expect(card).toHaveCount(0)
      await expect(piece(0)).toHaveCount(1, { timeout: 10_000 })
      await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible({ timeout: 5_000 })
      await expect(page.locator('.player-hud__cash').first()).toContainText('$1,700')
      await expect(card, 'it is not shown a second time').toHaveCount(0)
    })
  })
}

test.describe('while the card waits', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })

  test('the screen may change and the game may start again', async ({ game, page }) => {
    await game.startGame()
    const card = page.locator('.card-draw')
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await expect(card).toBeVisible({ timeout: 8_000 })
    await page.setViewportSize({ width: 1280, height: 800 })
    await card.getByRole('button', { name: 'Continue' }).click()
    await expect(page.locator('.board .space').nth(0).locator('.token[data-player-number="1"]')).toHaveCount(1, { timeout: 10_000 })
    await expect(page.getByRole('button', { name: 'End turn' }).filter({ visible: true }).first()).toBeVisible({ timeout: 5_000 })

    await page.setViewportSize({ width: 390, height: 740 })
    await page.getByRole('button', { name: 'End turn' }).tap()
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await expect(card).toBeVisible({ timeout: 8_000 })
    await page.locator('.header__settings-button').tap()
    await page.locator('.header__restart').tap()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete this game' }).tap()
    await page.locator('.setup__start').tap()
    await expect(page.locator('.board')).toBeVisible()
    await expect(card).toHaveCount(0)
  })
})

test.describe('a computer', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3, 3, 4], cardOrder: { chance: [0, 1, 2] } } })
  test('shows its card and goes on by itself', async ({ game, page }) => {
    void game // installs the dice before the app loads
    await page.goto('/')
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await page.locator('.setup__start').tap()
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await page.getByRole('button', { name: 'End turn' }).tap({ timeout: 10_000 })
    const card = page.locator('.card-draw')
    await expect(card).toContainText('Advance to GO', { timeout: 10_000 })
    await expect(card.getByRole('button')).toHaveCount(0)
    await expect(card).toHaveCount(0, { timeout: 4_000 })
    await expect(page.locator('.board .space').nth(0).locator('.token[data-player-number="2"]')).toHaveCount(1, { timeout: 10_000 })
  })
})

test.describe('the European board in Polish', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [3, 4], cardOrder: { chance: [1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] } } })
  test('the card and the game log name the space that is on the board', async ({ game, page }) => {
    void game // installs the dice before the app loads
    await page.goto('/')
    await page.locator('.header__language select').selectOption('pl')
    await page.locator('input[name="board-edition"][value="europe"]').check()
    await page.locator('.setup__start').tap()
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    const card = page.locator('.card-draw')
    await expect(card).toContainText('Przejdź na pole Venice.', { timeout: 8_000 })
    await card.getByRole('button', { name: 'Dalej' }).tap()
    await expect(page.locator('.board .space').nth(24).locator('.token[data-player-number="1"]')).toHaveCount(1, { timeout: 10_000 })
    await page.getByRole('button', { name: /^Kup/ }).filter({ visible: true }).first().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.locator('#mobile-tab-log').tap()
    await expect(page.locator('.game-log__entries')).toContainText('Przejdź na pole Venice.')
  })
})
