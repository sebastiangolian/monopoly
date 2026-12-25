import { test, expect } from './fixtures'
import { settled } from './helpers'
import { selectors } from './selectors'

const phone = { width: 390, height: 844 }

test.describe('Stage 31 mobile game flows', () => {
  test.use({ viewport: phone, e2eConfig: { dice: [2, 3, 2, 3] } })

  test('buys a property and pays rent without leaving the Game tab', async ({ game, page }) => {
    await game.startGame()
    await expect(page.getByRole('tab', { name: 'Game', exact: true })).toHaveAttribute('aria-selected', 'true')

    await game.roll()
    const purchase = page.getByRole('dialog', { name: 'Buy property' })
    await expect(purchase).toBeVisible()
    await expect(page.locator('.mobile-action-bar__actions').getByRole('button')).toHaveCount(0)
    await game.buy()
    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await page.getByRole('tab', { name: 'Game', exact: true }).click()
    await game.endTurn()
    await game.roll()

    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(selectors.players(page)).toContainText('Alice — $1,325')
    await expect(selectors.players(page)).toContainText('Bob — $1,475')
    await page.getByRole('tab', { name: 'Game', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'Game', exact: true })).toHaveAttribute('aria-selected', 'true')
  })

  test('runs an auction and awards the property to the highest bidder', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.pass()

    const auction = page.locator('[data-game-sheet="auction"]')
    await expect(auction).toBeVisible()
    await expect(auction).toHaveAttribute('aria-modal', 'true')
    await auction.getByLabel(/Your offer/).fill('100')
    await auction.getByRole('button', { name: 'Raise offer' }).click()
    await expect(auction).toContainText('$100')
    await auction.getByRole('button', { name: 'Drop out' }).click()

    await expect(auction).toHaveCount(0)
    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(selectors.players(page)).toContainText('Alice — $1,400')
    await expect(selectors.players(page)).toContainText('Reading Railroad')
  })

  test('proposes and accepts a trade after the full-screen hand-over', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.mobile-action-bar__trade').click()

    const form = page.locator('.panel__trade').filter({ has: page.locator('form') })
    await expect(form).toBeVisible()
    const tradeSheet = page.locator('[data-game-sheet="trade-create"]')
    await expect(tradeSheet).toHaveAttribute('role', 'dialog')
    await expect(tradeSheet).toHaveAttribute('aria-modal', 'true')
    await expect(tradeSheet.locator('.mobile-game-sheet__close')).toBeFocused()
    await form.getByRole('radio', { name: /Bob/ }).check()
    await form.locator('#trade-offer-cash').fill('100')
    await tradeSheet.locator('.mobile-game-sheet__close').focus()
    await page.keyboard.press('Shift+Tab')
    await expect(tradeSheet.locator('form button[type="submit"]')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(tradeSheet.locator('.mobile-game-sheet__close')).toBeFocused()
    await form.getByRole('button', { name: /review.*send/i }).click()

    const handover = page.getByRole('dialog', { name: /trade/i })
    await expect(handover).toBeVisible()
    await expect(handover).toHaveAttribute('aria-modal', 'true')
    await expect(handover.locator('.panel__trade-reveal')).toBeFocused()
    await expect(handover.locator('[data-trade-private="true"]')).toBeVisible()
    await expect(handover).not.toContainText('100')
    await expect(page.locator('.panel')).not.toContainText('$100')
    await handover.getByRole('button', { name: /Bob.*Continue/i }).click()
    await expect(handover).toContainText('$100')
    await expect(page.locator('.panel')).toContainText('$100')
    await expect(handover.getByRole('button', { name: 'Accept trade' })).toBeFocused()
    await handover.getByRole('button', { name: 'Accept trade' }).click()

    await expect(handover).toHaveCount(0)
    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(selectors.players(page)).toContainText('Alice — $1,400')
    await expect(selectors.players(page)).toContainText('Bob — $1,600')
  })

})

test.describe('Stage 31 deterministic debt flows', () => {
  test.use({
    viewport: phone,
    e2eConfig: { dice: [2, 3], propertyOwners: { 3: 0, 5: 1 }, playerCash: [10, 1500] },
  })

  test('raises funds through the Properties tab and settles rent debt on a phone', async ({ game, page }) => {
    await game.startGame()

    const debt = page.locator('[data-game-sheet="debt"]')
    await game.roll()
    await expect(debt).toBeVisible()
    await expect(debt).toHaveAttribute('aria-modal', 'true')
    await expect(debt).toContainText('$15')

    await (await settled(debt)).getByRole('button', { name: 'Properties' }).click()
    await expect(debt).toBeHidden()
    const properties = page.locator('.panel__properties')
    await expect(properties).toBeVisible()
    const baltic = properties.getByRole('listitem').filter({ hasText: 'Baltic Avenue' })
    await baltic.getByRole('button', { name: 'Mortgage' }).click()
    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(selectors.players(page)).toContainText('Alice — $30')

    await page.getByRole('tab', { name: 'Game', exact: true }).click()
    await expect(debt).toBeVisible()
    await debt.getByRole('button', { name: /settle/i }).click()
    await expect(page.locator('[data-game-sheet="debt"]')).toHaveCount(0)
    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(selectors.players(page)).toContainText('Alice — $15')
  })
})

test.describe('Stage 31 deterministic bankruptcy flow', () => {
  test.use({
    viewport: phone,
    e2eConfig: { dice: [2, 3], propertyOwners: { 5: 1 }, playerCash: [0, 1500] },
  })

  test('confirms bankruptcy to the creditor when the debtor cannot raise funds', async ({ game, page }) => {
    await game.startGame()
    await game.roll()

    const debt = page.locator('[data-game-sheet="debt"]')
    await expect(debt).toBeVisible()
    await expect(debt).toContainText('$25')
    await (await settled(debt)).getByRole('button', { name: /declare bankruptcy/i }).click()

    const confirmation = page.getByRole('alertdialog')
    await expect(confirmation).toBeVisible()
    await confirmation.getByRole('button', { name: /confirm bankruptcy/i }).click()

    await expect(debt).toHaveCount(0)
    await expect(page.locator('.panel__winner')).toContainText('Bob')
    const aliceStanding = page.locator('.panel__standings tbody tr').filter({ hasText: 'Alice' })
    await expect(aliceStanding).toContainText(/Bankrupt/i)
  })
})
test('landscape phone keeps board and active panel side by side without document scrolling', async ({ game, page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await game.startGame()

  const geometry = await page.evaluate(() => {
    const board = document.querySelector('.board')!.getBoundingClientRect()
    const panel = document.querySelector('.game-layout__panel')!.getBoundingClientRect()
    return {
      board: { left: board.left, right: board.right, top: board.top, bottom: board.bottom },
      panel: { left: panel.left, right: panel.right, top: panel.top, bottom: panel.bottom },
      documentHeight: document.documentElement.scrollHeight,
      viewportHeight: document.documentElement.clientHeight,
      scrollY: window.scrollY,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
    }
  })

  expect(geometry.panel.left).toBeGreaterThanOrEqual(geometry.board.right - 1)
  expect(geometry.panel.right).toBeLessThanOrEqual(geometry.viewportWidth)
  expect(geometry.documentHeight).toBeLessThanOrEqual(geometry.viewportHeight)
  expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewportWidth)
  expect(geometry.scrollY).toBe(0)
  await expect(page.locator('.game-layout__panel')).toBeVisible()
})
