import { test, expect } from './fixtures'

// The first and the last screen on a phone: the pieces players will move, what a saved game holds, who won.

const phone = { hasTouch: true, isMobile: true }

test.describe('new and saved game', () => {
  test.use({ ...phone, viewport: { width: 412, height: 780 }, e2eConfig: { playerCash: [820, 1430] } })

  test('the form shows the pieces and fills the screen; a saved game shows its players', async ({ game, page }) => {
    await page.goto('/')
    await expect(page.locator('.start-hero')).toBeVisible()
    await expect(page.locator('.setup__player-token .token-figure')).toHaveCount(2)
    const box = await page.locator('form.setup').boundingBox()
    expect(Math.round(box!.y + box!.height), 'the form ends at the bottom edge').toBe(780)

    await game.startGame()
    await page.reload()
    const players = page.locator('.saved-game__player')
    await expect(players).toHaveText([/\$820$/, /\$1,430$/])
    await expect(players.first()).toHaveAttribute('aria-current', 'true')
    await page.getByRole('button', { name: 'Resume game' }).tap()
    await expect(page.locator('.board')).toBeVisible()
  })
})

test.describe('short screen', () => {
  test.use({ ...phone, viewport: { width: 360, height: 640 } })

  test('the picture gives way to the form', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('form.setup')).toBeVisible()
    await expect(page.locator('.start-hero')).toBeHidden()
  })
})

test.describe('game over', () => {
  test.use({ ...phone, viewport: { width: 390, height: 664 }, e2eConfig: { round: 10, dice: [1, 3, 1, 3], playerCash: [900, 5000] } })

  test("the winner's piece stands above the standings", async ({ game, page }) => {
    void game // installs the deterministic state before the app loads
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.locator('input[name="game-length"][value="rounds"]').check()
    await page.locator('input[name="round-limit"][value="10"]').check()
    await page.locator('.setup__start').tap()
    for (let step = 0; step < 4; step++) await page.locator('.mobile-action-bar__actions > button').first().tap()
    await expect(page.locator('.game-over-hero__piece')).toHaveAttribute('data-player-number', '2')
    await expect(page.locator('.is-winner .panel__standings-token')).toHaveAttribute('data-player-number', '2')
  })
})
