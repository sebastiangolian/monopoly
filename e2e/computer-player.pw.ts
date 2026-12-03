import { test, expect } from './fixtures'
import { selectors } from './selectors'

test.describe('computer player turn automation', () => {
  test.use({ e2eConfig: { dice: [1, 2] } })

  test('runs a computer turn and returns control to the human without computer input', async ({ game, page }) => {
    await game.startGame({ players: ['Alice', 'Bob'] })

    await page.locator('input[name="player-controller-2"][value="computer"]').check()
    await selectors.button(page, 'Start game').click()

    await expect(selectors.turn(page)).toContainText("Alice's turn")
    await game.roll()
    await expect(selectors.actions(page)).toContainText('Pass')
    await game.pass()

    // The computer automatically leaves the auction, takes its turn, resolves
    // any purchase/pass decision, and ends its turn without a user click.
    await expect(selectors.turn(page)).toContainText("Alice's turn", { timeout: 15_000 })
    await expect(selectors.events(page)).toContainText('Bob', { timeout: 5_000 })
    await expect(selectors.actions(page)).toContainText(/Roll dice|Roll again/)
    await expect(selectors.actions(page)).toBeVisible()
  })

  test('keeps the normal human purchase and end-turn flow available in a mixed game', async ({ game, page }) => {
    await game.startGame({ players: ['Alice', 'Bob'] })
    await page.locator('input[name="player-controller-2"][value="computer"]').check()
    await selectors.button(page, 'Start game').click()

    await game.roll()
    await expect(selectors.button(page, 'Buy property Reading Railroad ($200)')).toBeVisible()
    await game.buy()
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await expect(selectors.actions(page)).toContainText('End turn')

    await game.endTurn()
    await expect(selectors.turn(page)).toContainText("Alice's turn", { timeout: 15_000 })
  })
})
