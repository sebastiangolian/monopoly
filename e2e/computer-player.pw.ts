import { test, expect } from './fixtures'
import { selectors } from './selectors'

test.describe('computer player turn automation', () => {
  test.use({ e2eConfig: { dice: [2, 3] } })

  test('runs a computer turn and returns control to the human without computer input', async ({ game }) => {
    const page = game.page
    await page.goto('/')
    await selectors.textbox(page, 'Player 1 name').fill('Alice')
    await selectors.textbox(page, 'Player 2 name').fill('Bob')
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await selectors.button(page, 'Start game').click()

    await expect(selectors.turn(page)).toContainText("Alice's turn")
    await page.waitForTimeout(400)
    await expect(selectors.actions(page)).toContainText(/Roll dice|Roll again/)
    await page.getByRole('button', { name: /^Roll dice|^Roll again/ }).click()
    await expect(selectors.button(page, 'Buy property Reading Railroad ($200)')).toBeVisible()
    await selectors.button(page, 'Buy property Reading Railroad ($200)').click()
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await selectors.button(page, 'End turn').click()

    // Bob's roll, purchase/pass decision, and end turn are all automatic.
    await expect(selectors.turn(page)).toContainText("Alice's turn", { timeout: 15_000 })
    await expect(selectors.events(page)).toContainText('Computer 2', { timeout: 5_000 })
    await expect(selectors.actions(page)).toContainText(/Roll dice|Roll again/)
    await expect(selectors.actions(page)).toBeVisible()
  })
})
