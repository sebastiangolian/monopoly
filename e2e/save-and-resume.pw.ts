import { test, expect } from './fixtures'
import { selectors } from './selectors'

test.describe('save and resume', () => {
  test.use({ e2eConfig: { dice: [2, 3, 1, 2] } })

  test('restores the active player, turn phase, cash and property ownership after reload', async ({ game, page }) => {
    await game.startGame({ players: ['Alice', 'Bob'] })

    await expect(selectors.turn(page)).toContainText("Alice's turn")
    await game.roll()
    await expect(selectors.button(page, 'Buy property Reading Railroad ($200)')).toBeVisible()
    await game.buy()

    await expect(selectors.players(page)).toContainText('Alice — $1,300')
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await expect(selectors.actions(page)).toContainText('End turn')

    await game.endTurn()
    await expect(selectors.turn(page)).toContainText("Bob's turn")
    await expect(selectors.button(page, 'Roll dice')).toBeVisible()

    await page.reload()

    await expect(page.getByRole('heading', { name: 'Saved game found' })).toBeVisible()
    await page.getByRole('button', { name: 'Resume game' }).click()

    await expect(selectors.turn(page)).toContainText("Bob's turn")
    await expect(selectors.button(page, 'Roll dice')).toBeVisible()
    await expect(selectors.players(page)).toContainText('Alice — $1,300')
    await expect(selectors.players(page)).toContainText('Bob — $1,500')
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await expect(selectors.players(page)).toContainText('Bob')
  })
})
