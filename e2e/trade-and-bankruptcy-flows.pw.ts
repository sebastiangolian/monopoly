import { test, expect } from './fixtures'
import { selectors } from './selectors'

test.describe('player trades', () => {
  test.use({ e2eConfig: { ownedProperties: [3] } })

  test('exchanges a property for cash and updates both players atomically', async ({ game, page }) => {
    await game.startGame()

    // Stage 50: the trade form opens on demand.
    await page.locator('.mobile-action-bar__trade').click()
    await page.getByRole('radiogroup', { name: 'Trade with' }).getByRole('radio', { name: /Bob/ }).check()
    await selectors.textbox(page, 'Cash requested').fill('100')
    await page.getByLabel('Baltic Avenue', { exact: true }).check()
    await selectors.button(page, 'Review and send offer').click()

    await selectors.dialog(page, 'Trade offer — pass the device').getByRole('button', { name: /Bob.*Continue/i }).click()
    const offer = page.locator('[data-game-sheet="trade-confirmation"]')
    await expect(offer).toContainText('Alice gives')
    await expect(offer).toContainText('Baltic Avenue')
    await expect(offer).toContainText('Bob gives')
    await expect(offer).toContainText('Cash: $100')
    await offer.getByRole('button', { name: 'Accept trade' }).click()

    await expect(selectors.players(page)).toContainText('Alice — $1,540')
    await expect(selectors.players(page)).toContainText('Bob — $1,400')
    // Player rows are on the Players tab since Stage 41; role queries skip the hidden tab panel.
    await page.getByRole('tablist', { name: 'Game panel navigation' }).getByRole('tab', { name: 'Players' }).click()
    // Check each player's own row: filtering the whole list by a name still matched the other rows.
    const alice = selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })
    const bob = selectors.players(page).getByRole('listitem').filter({ hasText: 'Bob —' })
    await expect(alice).toContainText('No purchasable properties owned.')
    await expect(alice).not.toContainText('Baltic Avenue')
    await expect(bob).toContainText('Baltic Avenue')
  })
})


test.describe('bankruptcy and winner', () => {
  test.use({ e2eConfig: { dice: [1, 2, 1, 4, 1, 2, 1, 2, 1, 1] } })

  test('eliminates an insolvent player and awards the game to the sole survivor', async ({ game, page }) => {
    await game.startGame()

    // Alice buys Baltic Avenue; Bob buys Reading Railroad; Alice buys Oriental
    // Avenue; Bob buys Vermont Avenue. Every move is a real UI dice roll.
    await game.roll()
    await game.buy()
    await game.endTurn()

    await game.roll()
    await game.buy()
    await game.endTurn()

    await game.roll()
    await game.buy()
    await game.endTurn()

    await game.roll()
    await game.buy()
    await game.endTurn()

    // Alice trades all remaining cash for Reading Railroad. Bob keeps Vermont,
    // the next space Alice will land on, so the subsequent rent is unaffordable.
    // Stage 50: the trade form opens on demand.
    await page.locator('.mobile-action-bar__trade').click()
    await page.getByRole('radiogroup', { name: 'Trade with' }).getByRole('radio', { name: /Bob/ }).check()
    await page.getByLabel(/Cash \(available:/).fill('1340')
    await page.getByLabel('Reading Railroad', { exact: true }).check()
    await selectors.button(page, 'Review and send offer').click()

    await selectors.dialog(page, 'Trade offer — pass the device').getByRole('button', { name: /Bob.*Continue/i }).click()
    const offer = page.locator('[data-game-sheet="trade-confirmation"]')
    await expect(offer).toContainText('Alice gives')
    await expect(offer).toContainText('Cash: $1,340')
    await expect(offer).toContainText('Bob gives')
    await expect(offer).toContainText('Reading Railroad')
    await offer.getByRole('button', { name: 'Accept trade' }).click()

    await expect(selectors.players(page)).toContainText('Alice — $0')
    await expect(selectors.players(page)).toContainText('Bob — $2,540')

    await game.roll()
    const debt = page.getByRole('dialog', { name: 'Payment required' })
    await expect(debt).toBeVisible()
    await expect(debt).toContainText(/Outstanding amount: \$\d+/)
    await expect(debt).toContainText('Creditor: Bob')

    await selectors.button(page, 'Declare bankruptcy…').click()
    const confirmation = page.getByRole('alertdialog', { name: 'Confirm bankruptcy' })
    await expect(confirmation).toContainText('Declare bankruptcy to Bob')
    await confirmation.getByRole('button', { name: 'Confirm bankruptcy' }).click()

    await expect(page.getByRole('heading', { name: 'Game over' })).toBeVisible()
    await expect(page.getByText('Bob wins!', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Bankruptcy: Alice' })).toBeVisible()
    await expect(page.getByText('Creditor: Bob')).toBeVisible()
    await expect(selectors.players(page)).toContainText('Alice — $0 (Bankrupt)')
    await expect(selectors.players(page)).toContainText('Bob — $2,540')
    await expect(selectors.players(page).filter({ hasText: 'Bob' })).toContainText('Baltic Avenue')
    await expect(selectors.players(page).filter({ hasText: 'Bob' })).toContainText('Oriental Avenue')
    await expect(selectors.players(page).filter({ hasText: 'Bob' })).toContainText('Reading Railroad')
  })
})
