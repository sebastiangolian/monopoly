import { test, expect } from './fixtures'
import { selectors } from './selectors'

const desktop = { width: 1280, height: 900 }
const centre = (page: import('@playwright/test').Page) => page.locator('.board-center-actions')
const orderWithFirst = (first: number) => [first, ...Array.from({ length: 16 }, (_, index) => index).filter((index) => index !== first)]

test.describe('Stage 41 board-centre purchase and rent', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [2, 3, 2, 3] } })

  test('buys a property from the centre and reflects rent after the next roll', async ({ game, page }) => {
    await game.startGame()
    const boardCentre = centre(page)

    await expect(boardCentre).toBeVisible()
    await expect(boardCentre).toContainText('Alice')
    await expect(boardCentre).toContainText('GO')
    await boardCentre.getByRole('button', { name: 'Roll dice' }).click()

    const purchase = page.getByRole('dialog', { name: 'Buy property' })
    await expect(purchase).toBeVisible()
    await expect(boardCentre).toContainText('Buy property')
    await expect(boardCentre.getByRole('button', { name: 'Buy property' })).toHaveCount(0)
    await expect(boardCentre.getByRole('button', { name: 'Pass' })).toHaveCount(0)
    await expect(purchase).toHaveAttribute('aria-modal', 'true')
    await expect(purchase.getByRole('button', { name: 'Buy property' })).toBeFocused()
    await page.locator('.game-layout__panel > .panel').focus()
    await expect(purchase.getByRole('button', { name: 'Buy property' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(purchase).toBeVisible()
    await expect(purchase.getByRole('button', { name: 'Buy property' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(purchase.getByRole('button', { name: 'Pass' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(purchase.getByRole('button', { name: 'Buy property' })).toBeFocused()
    await purchase.getByRole('button', { name: 'Buy property' }).click()
    await expect(purchase).toHaveCount(0)
    await expect(page.locator('.game-layout__panel > .panel')).toBeFocused()
    const notification = page.getByRole('status').filter({ hasText: 'Alice bought Reading Railroad' })
    await expect(notification).toBeVisible()
    await expect(notification).not.toBeFocused()
    await expect(notification).toHaveAttribute('aria-live', 'polite')
    // Stage 49: the notification can be dismissed with a tap; it never takes focus.
    await expect(notification).toHaveCSS('cursor', 'pointer')
    await expect(selectors.events(page)).toContainText('Alice bought Reading Railroad')
    await expect(notification).toBeHidden({ timeout: 6000 })
    await expect(selectors.events(page)).toContainText('Alice bought Reading Railroad')
    await expect(boardCentre.getByRole('button', { name: 'End turn' })).toBeVisible()
    await expect(boardCentre).toContainText('$1,300')

    await boardCentre.getByRole('button', { name: 'End turn' }).click()
    await centre(page).getByRole('button', { name: 'Roll dice' }).click()

    await expect(selectors.players(page)).toContainText('Alice — $1,325')
    await expect(selectors.players(page)).toContainText('Bob — $1,475')
    await expect(centre(page)).toContainText('Bob')
    await expect(centre(page).getByRole('button', { name: 'End turn' })).toBeVisible()
  })
})

test.describe('Stage 41 board-centre auction', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [2, 3] } })

  test('opens and completes an auction from the centre Pass action', async ({ game, page }) => {
    await game.startGame()
    const boardCentre = centre(page)
    await boardCentre.getByRole('button', { name: 'Roll dice' }).click()
    const purchase = page.getByRole('dialog', { name: 'Buy property' })
    await expect(purchase).toBeVisible()
    await purchase.getByRole('button', { name: 'Pass' }).click()

    const auction = selectors.auction(page)
    await expect(auction).toBeVisible()
    // Stage 48: the bid controls live only in the auction dialog, not in the centre behind it.
    await expect(boardCentre.getByRole('button', { name: 'Raise offer' })).toHaveCount(0)
    await expect(boardCentre).toContainText('Property auction')
    await auction.getByLabel(/Your offer/).fill('100')
    await auction.getByRole('button', { name: 'Raise offer' }).click()
    await expect(auction).toContainText('$100')
    await auction.getByRole('button', { name: 'Drop out' }).click()

    await expect(auction).toHaveCount(0)
    await expect(selectors.players(page)).toContainText('Reading Railroad')
  })
})

test.describe('Stage 41 board-centre debt', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [2, 3], propertyOwners: { 5: 1 }, playerCash: [10, 1500] } })

  test('keeps ordinary centre actions unavailable while a rent debt decision is active', async ({ game, page }) => {
    await game.startGame()
    const boardCentre = centre(page)
    await boardCentre.getByRole('button', { name: 'Roll dice' }).click()

    const debt = page.getByRole('dialog', { name: 'Payment required' })
    await expect(debt).toBeVisible()
    await expect(debt).toContainText('Outstanding amount: $15')
    await expect(boardCentre.getByRole('button', { name: /Settle debt/ })).toBeDisabled()
    await debt.getByRole('button', { name: /Declare bankruptcy/i }).click()

    const confirmation = page.getByRole('alertdialog', { name: 'Confirm bankruptcy' })
    await expect(confirmation).toBeVisible()
    await confirmation.getByRole('button', { name: 'Confirm bankruptcy' }).click()
    const gameOver = page.getByRole('dialog', { name: 'Game over' })
    await expect(gameOver).toBeVisible()
    await expect(gameOver).toHaveAttribute('aria-modal', 'true')
    await expect(gameOver.getByRole('button', { name: 'New game' })).toBeFocused()
  })
})

test.describe('Stage 41 board-centre jail actions', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [3, 4, 1, 2], cardOrder: { chance: orderWithFirst(9) } } })

  test('shows only jail decisions after a Chance card sends the player to Jail', async ({ game, page }) => {
    await game.startGame()
    const boardCentre = centre(page)
    await boardCentre.getByRole('button', { name: 'Roll dice' }).click()
    await expect(boardCentre.getByRole('button', { name: 'End turn' })).toBeVisible()

    await boardCentre.getByRole('button', { name: 'End turn' }).click()
    await centre(page).getByRole('button', { name: 'Roll dice' }).click()
    const purchase = page.getByRole('dialog', { name: 'Buy property' })
    await expect(purchase).toBeVisible()
    await purchase.getByRole('button', { name: 'Buy property' }).click()
    await centre(page).getByRole('button', { name: 'End turn' }).click()

    await expect(centre(page)).toContainText('Alice')
    const jail = page.getByRole('dialog', { name: 'In Jail' })
    await expect(jail).toBeVisible()
    await expect(boardCentre.getByRole('button', { name: 'Roll for doubles' })).toBeVisible()
    await expect(jail.getByRole('button', { name: 'Pay bail $50' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(jail).toBeVisible()
    await expect(jail.getByRole('button', { name: 'Pay bail $50' })).toBeVisible()
    await expect(jail.getByRole('button', { name: 'Roll for doubles' })).toBeVisible()
  })
})

test.describe('Stage 41 board-centre trading', () => {
  test.use({ viewport: desktop, e2eConfig: { ownedProperties: [3] } })

  test('completes a private hot-seat trade without exposing the offer before handover', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.panel__navigation-trade').click()

    const form = page.locator('.panel__trade').filter({ has: page.locator('form') })
    await expect(form).toBeVisible()
    await form.getByRole('radio', { name: /Bob/ }).check()
    await form.getByLabel('Cash requested').fill('100')
    await form.getByLabel('Baltic Avenue', { exact: true }).check()
    await form.getByRole('button', { name: 'Review and send offer' }).click()

    const handover = selectors.dialog(page, 'Trade offer — pass the device')
    const continueButton = handover.getByRole('button', { name: /Bob.*Continue/i })
    await expect(handover).toBeVisible()
    await expect(centre(page)).toContainText('pass the device')
    await expect(continueButton).toBeFocused()
    await expect(handover).not.toContainText('Cash: $100')
    await page.keyboard.press('Shift+Tab')
    await expect(continueButton).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(handover).toBeVisible()
    await expect(handover).not.toContainText('Cash: $100')
    await continueButton.click()
    await expect(handover).toContainText('Cash: $100')
    await expect(handover.getByRole('button', { name: 'Accept trade' })).toBeFocused()
    await handover.getByRole('button', { name: 'Accept trade' }).click()

    await expect(handover).toHaveCount(0)
    await expect(selectors.players(page)).toContainText('Alice — $1,540')
    await expect(selectors.players(page)).toContainText('Bob — $1,400')
  })
})

test.describe('Stage 41 board-centre save and resume', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [2, 3, 1, 2] } })

  test('restores the current player and relevant action in the centre after save and resume', async ({ game, page }) => {
    await game.startGame()
    await centre(page).getByRole('button', { name: 'Roll dice' }).click()
    await page.getByRole('dialog', { name: 'Buy property' }).getByRole('button', { name: 'Buy property' }).click()
    await centre(page).getByRole('button', { name: 'End turn' }).click()

    await page.reload()
    await page.getByRole('button', { name: 'Resume game' }).click()

    await expect(centre(page)).toContainText('Bob')
    await expect(centre(page).getByRole('button', { name: 'Roll dice' })).toBeVisible()
    await expect(selectors.players(page)).toContainText('Alice — $1,300')
    await expect(selectors.players(page)).toContainText('Reading Railroad')
  })
})

test.describe('Stage 41 board-centre AI turns', () => {
  test.use({ viewport: desktop, e2eConfig: { dice: [2, 3, 2, 3] } })

  test('shows a non-interactive thinking state during a computer turn, then returns control to the human', async ({ game, page }) => {
    await page.goto('/')
    await page.locator('input[name="player-controller-0"][value="human"]').check()
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await selectors.textbox(page, 'Player 1 name').fill('Alice')
    await selectors.textbox(page, 'Player 2 name').fill('Bot')
    await selectors.button(page, 'Start game').click()

    const boardCentre = centre(page)
    await expect(boardCentre.getByRole('button', { name: 'Roll dice' })).toBeVisible()
    await boardCentre.getByRole('button', { name: 'Roll dice' }).click()
    await page.getByRole('dialog', { name: 'Buy property' }).getByRole('button', { name: 'Buy property' }).click()
    await boardCentre.getByRole('button', { name: 'End turn' }).click()

    await expect(boardCentre.getByRole('status')).toBeVisible()
    await expect(boardCentre.getByRole('button')).toHaveCount(0)
    await expect(boardCentre.getByRole('button', { name: 'Roll dice' })).toBeVisible({ timeout: 15_000 })
    await expect(boardCentre).toContainText('Alice')
  })
})


test.describe('Stage 41 safe dismissal and private trade focus', () => {
  test.use({ viewport: { width: 390, height: 844 }, e2eConfig: { ownedProperties: [3] } })

  test('dismisses the optional trade-creation sheet with Escape and restores its opener', async ({ game, page }) => {
    await game.startGame()
    const launch = page.locator('.mobile-action-bar__trade')
    await launch.click()
    const form = page.locator('[data-game-sheet="trade-create"]')
    await expect(form).toBeVisible()
    await expect(form).toHaveAttribute('role', 'dialog')
    await page.keyboard.press('Escape')
    await expect(form).toBeHidden()
    await expect(launch).toBeFocused()
  })

  test('allows Escape to reject a revealed hot-seat offer but never reveals it before handover', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.mobile-action-bar__trade').click()
    const form = page.locator('.panel__trade').filter({ has: page.locator('form') })
    await form.getByRole('radio', { name: /Bob/ }).check()
    await form.getByLabel('Cash requested').fill('100')
    await form.getByLabel('Baltic Avenue', { exact: true }).check()
    await form.getByRole('button', { name: 'Review and send offer' }).click()

    const handover = selectors.dialog(page, 'Trade offer — pass the device')
    await expect(handover).toBeVisible()
    await expect(handover).not.toContainText('Cash: $100')
    await page.keyboard.press('Escape')
    await expect(handover).toBeVisible()
    await expect(handover).not.toContainText('Cash: $100')

    await handover.getByRole('button', { name: /Bob.*Continue/i }).click()
    // On a phone the opened offer no longer asks to pass the device.
    const offer = page.locator('[data-game-sheet="trade-confirmation"]')
    await expect(offer.getByRole('button', { name: 'Accept trade' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(offer).toHaveCount(0)
    await expect(selectors.events(page)).toContainText('trade')
  })
})
