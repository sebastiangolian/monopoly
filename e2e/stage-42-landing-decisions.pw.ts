import { selectComputerSpeed } from './helpers'
import { expect, test } from './fixtures'
import { selectors } from './selectors'

test.describe('Stage 42 landing decisions and notifications', () => {
  test.describe('unowned property decisions', () => {
    test.use({ e2eConfig: { dice: [1, 2] } })

    test('defers purchase dialog until the token reaches the unowned property and shows one Buy/Pass set', async ({ game, page }) => {
      await game.startGame()
      await game.roll()

      const token = page.locator('.token--moving')
      const purchase = page.getByRole('dialog', { name: 'Buy property' })
      await expect(token).toHaveCount(1)
      await expect(purchase).toBeHidden()
      await expect(page.locator('.mobile-action-bar').getByRole('button', { name: /Buy property|Pass/ })).toHaveCount(0)

      await expect(token).toHaveCount(0, { timeout: 5_000 })
      await expect(purchase).toBeVisible()
      await expect(purchase.getByRole('button', { name: 'Buy property' })).toHaveCount(1)
      await expect(purchase.getByRole('button', { name: 'Pass' })).toHaveCount(1)
      await expect(page.getByRole('button', { name: 'Buy property' })).toHaveCount(1)
    })

    test('reduced motion presents the landing decision immediately without animating the token', async ({ game, page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await game.startGame()
      await game.roll()

      await expect(page.locator('.token--moving')).toHaveCount(0)
      await expect(page.getByRole('dialog', { name: 'Buy property' })).toBeVisible()
    })
  })

  test.describe('card-driven movement', () => {
    test.use({
      e2eConfig: {
        dice: [3, 4],
        cardOrder: { chance: [8, 0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15] },
      },
    })

    test('shows a card notification only after both the initial and card movement have settled', async ({ game, page }) => {
      await game.startGame()
      await game.roll()

      const token = page.locator('.token--moving')
      const notification = page.locator('.game-notification')
      await expect(token).toHaveCount(1)
      await expect(notification).toBeHidden()
      // The piece waits on the card space until the card is read.
      await selectors.card(page, 'chance').getByRole('button', { name: 'Continue' }).click()
      await expect(notification).toBeHidden()
      await expect(token).toHaveCount(0, { timeout: 8_000 })
      await expect(notification).toBeVisible()
      // Stage 49: only the latest event is shown (the tax after moving back); the card that
      // moved the token is counted in "+1 more" and stays in the game log.
      await expect(notification).toContainText('paid $200 in income tax', { timeout: 10_000 })
      await expect(notification).toContainText('+1 more — see Game log')
      await expect(page.locator('.game-log__entries')).toContainText('drew Chance: “Go back 3 spaces.”')
      await expect(page.locator('.space--active-player')).toHaveAttribute('aria-label', /Income Tax/)
    })
  })

  test.describe('computer movement synchronization', () => {
    test.use({ e2eConfig: { dice: [1, 3, 1, 2] } })

    test('computer waits for its token to reach Baltic Avenue before buying it', async ({ game, page }) => {
      // Accessing the game fixture installs e2eConfig before the app loads.
      // Keep the manual setup flow so this scenario can configure human/computer controllers.
      void game
      await page.goto('/')
      await page.locator('input[name="player-controller-0"][value="human"]').check()
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await selectors.textbox(page, 'Player 1 name').fill('Alice')
      await selectors.textbox(page, 'Player 2 name').fill('Bot')
      await selectors.button(page, 'Start game').click()
      await selectComputerSpeed(page, 'normal')

      // Alice rolls 1+3 to Income Tax; Bot rolls 1+2 from GO to Baltic Avenue.
      await selectors.button(page, /^(Roll dice|Roll again)$/).click()
      const aliceToken = page.locator('.token--moving[title="Alice"]')
      await expect(aliceToken).toHaveCount(1, { timeout: 5_000 })
      await expect(aliceToken).toHaveCount(0, { timeout: 10_000 })
      const endTurn = selectors.button(page, 'End turn')
      await expect(endTurn).toBeVisible()
      await endTurn.click()

      await expect(page.locator('.mobile-action-bar__status')).toContainText('Bot is thinking', { timeout: 5_000 })
      const token = page.locator('.token--moving[title="Bot"]')
      const gameLog = page.locator('.game-log__entries')
      await expect(token).toHaveCount(1, { timeout: 5_000 })
      await expect(gameLog).not.toContainText(/Bot.*bought Baltic Avenue/)
      await expect(page.getByRole('dialog', { name: 'Buy property' })).toBeHidden()

      // The purchase is the computer's next domain action. It must not be
      // committed while its token is still traversing the board.
      await expect(token).toHaveCount(0, { timeout: 8_000 })
      await expect(gameLog).toContainText(/Bot.*bought Baltic Avenue/, { timeout: 5_000 })
    })
  })
})
