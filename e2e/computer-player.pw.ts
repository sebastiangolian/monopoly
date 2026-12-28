import { test, expect } from './fixtures'
import { openPlayers } from './helpers'
import { selectors } from './selectors'

test.describe('computer player turn automation', () => {
  // Both the human and computer roll consume the shared deterministic queue.
  test.use({ e2eConfig: { dice: [2, 3, 2, 3] } })

  test('runs a computer turn and returns control to the human without computer input', async ({ game }) => {
    const page = game.page
    await page.goto('/')
    await page.locator('input[name="player-controller-0"][value="human"]').check()
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    // Selecting a controller resets its default name; set both names last.
    await selectors.textbox(page, 'Player 1 name').fill('Alice')
    await selectors.textbox(page, 'Player 2 name').fill('Bob')
    await selectors.button(page, 'Start game').click()

    await expect(selectors.turn(page)).toContainText('Alice')
    await page.waitForTimeout(400)
    await expect(selectors.actions(page)).toContainText(/Roll dice|Roll again/)
    await page.getByRole('button', { name: /^Roll dice|^Roll again/ }).click()
    await expect(page.getByRole('dialog', { name: 'Buy property' })).toBeVisible()
    await page.getByRole('dialog', { name: 'Buy property' }).getByRole('button', { name: 'Buy property' }).click()
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await selectors.button(page, 'End turn').click()

    // Bob's roll, purchase/pass decision, and end turn are all automatic.
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 15_000 })
    await expect(selectors.events(page)).toContainText('Bob', { timeout: 5_000 })
    await expect(selectors.actions(page)).toContainText(/Roll dice|Roll again/)
    await expect(selectors.actions(page)).toBeVisible()
  })
})


test.describe('Stage 41 human-versus-computer board-first regression', () => {
  test.use({ viewport: { width: 390, height: 844 }, e2eConfig: { dice: [2, 3, 2, 3] } })

  test('keeps mobile navigation and human actions available after an automated computer turn', async ({ game, page }) => {
    await page.goto('/')
    await page.locator('input[name="player-controller-0"][value="human"]').check()
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await selectors.textbox(page, 'Player 1 name').fill('Alice')
    await selectors.textbox(page, 'Player 2 name').fill('Bob')
    await selectors.button(page, 'Start game').click()

    const navigation = page.getByRole('tablist', { name: 'Game panel navigation' })
    await expect(navigation).toBeVisible()
    await expect(navigation.getByRole('tab')).toHaveCount(4)
    await expect(page.locator('.mobile-action-bar')).toBeVisible()

    await selectors.button(page, 'Roll dice').click()
    await page.getByRole('dialog', { name: 'Buy property' }).getByRole('button', { name: 'Buy property' }).click()
    await selectors.button(page, 'End turn').click()

    // Bob's turn is fully automated; the game must return to Alice without
    // exposing computer-only decisions as human actions.
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 15_000 })
    await navigation.getByRole('tab', { name: 'Players' }).click()
    await expect(page.locator('#mobile-players-panel')).toContainText('Bob')
    await openPlayers(page)
    await expect(page.locator('#mobile-players-panel')).toContainText('Computer')
    await navigation.getByRole('tab', { name: 'Log' }).click()
    await expect(page.locator('#mobile-log-panel')).toContainText('Bob')
    await navigation.getByRole('tab', { name: 'Game', exact: true }).click()
    await expect(page.locator('.mobile-action-bar').getByRole('button', { name: 'Roll dice' })).toBeVisible()
  })
})
