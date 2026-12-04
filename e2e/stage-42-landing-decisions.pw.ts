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
      await expect(page.locator('.board-center-actions').getByRole('button', { name: /Buy property|Pass/ })).toHaveCount(0)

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
      await expect(token).toHaveCount(0, { timeout: 8_000 })
      await expect(notification).toBeVisible()
      await expect(notification).toContainText('drew Chance: “Go back 3 spaces.”', { timeout: 10_000 })
      await expect(page.locator('.space--active-player')).toHaveAttribute('aria-label', /Income Tax/)
    })
  })

  test.describe('computer movement synchronization', () => {
    test.use({
      e2eConfig: {
        dice: [1, 2, 3, 4],
        cardOrder: { chance: [8, 0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15] },
      },
    })

    test('computer turns wait for token movement before exposing the landing result', async ({ page }) => {
      await page.goto('/')
      await page.locator('input[name="player-controller-0"][value="human"]').check()
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await selectors.textbox(page, 'Player 1 name').fill('Alice')
      await selectors.textbox(page, 'Player 2 name').fill('Bot')
      await selectors.button(page, 'Start game').click()
      await page.locator('#computer-turn-speed').selectOption('fast')

      await selectors.button(page, /^(Roll dice|Roll again)$/).click()
      await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 10_000 })
      await page.getByRole('dialog', { name: 'Buy property' }).getByRole('button', { name: 'Buy property' }).click()
      await selectors.button(page, 'End turn').click()

      await expect(page.locator('.panel__computer-thinking')).toContainText('Bot', { timeout: 5_000 })
      const token = page.locator('.token--moving')
      const gameLog = page.locator('.game-log__entries')
      await expect(token).toHaveCount(1, { timeout: 5_000 })
      const logBeforeLanding = await gameLog.innerText()
      await page.evaluate(() => {
        const log = document.querySelector('.game-log__entries')
        if (!log) throw new Error('Game log is not mounted')
        const observer = new MutationObserver(() => {
          document.documentElement.dataset.gameLogChangedDuringMovement = 'true'
        })
        observer.observe(log, { childList: true, subtree: true, characterData: true })
        document.documentElement.dataset.gameLogChangedDuringMovement = 'false'
        ;(window as typeof window & { __landingLogObserver?: MutationObserver }).__landingLogObserver = observer
      })
      await expect(token).toHaveCount(0, { timeout: 8_000 })
      const logChangedDuringMovement = await page.evaluate(() => {
        ;(window as typeof window & { __landingLogObserver?: MutationObserver }).__landingLogObserver?.disconnect()
        return document.documentElement.dataset.gameLogChangedDuringMovement
      })
      expect(logChangedDuringMovement).toBe('false')
      await expect(gameLog).not.toHaveText(logBeforeLanding, { timeout: 5_000 })
    })
  })
})
