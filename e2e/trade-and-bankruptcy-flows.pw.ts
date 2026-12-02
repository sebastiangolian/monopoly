import { test, expect } from './fixtures'
import { selectors } from './selectors'

test.describe('player trades', () => {
  test.use({ e2eConfig: { dice: [1, 2] } })

  test('exchanges a property for cash and updates both players atomically', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.buy()

    await selectors.select(page, 'Trade with').selectOption({ label: 'Bob' })
    await selectors.textbox(page, 'Cash requested').fill('100')
    await page.getByLabel('Baltic Avenue', { exact: true }).check()
    await selectors.button(page, 'Review and send offer').click()

    const offer = selectors.dialog(page, 'Trade offer — pass the device')
    await expect(offer).toContainText('Alice gives')
    await expect(offer).toContainText('Baltic Avenue')
    await expect(offer).toContainText('Bob gives')
    await expect(offer).toContainText('Cash: $100')
    await offer.getByRole('button', { name: 'Accept trade' }).click()

    await expect(selectors.players(page)).toContainText('Alice — $1540')
    await expect(selectors.players(page)).toContainText('Bob — $1400')
    await expect(selectors.players(page).filter({ hasText: 'Alice' })).not.toContainText('Baltic Avenue')
    await expect(selectors.players(page).filter({ hasText: 'Bob' })).toContainText('Baltic Avenue')
  })
})
