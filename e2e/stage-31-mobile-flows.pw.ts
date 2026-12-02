import { test, expect } from './fixtures'
import { selectors } from './selectors'

const phone = { width: 390, height: 844 }

test.describe('Stage 31 mobile game flows', () => {
  test.use({ viewport: phone })

  test('buys a property and pays rent without leaving the Game tab', async ({ game, page }) => {
    await game.startGame()
    await expect(page.getByRole('tab', { name: 'Game' })).toHaveAttribute('aria-selected', 'true')

    await game.roll()
    await expect(selectors.button(page, 'Buy property Reading Railroad ($200)')).toBeVisible()
    await game.buy()
    await expect(selectors.players(page)).toContainText('Reading Railroad')
    await game.endTurn()
    await game.roll()

    await expect(selectors.players(page)).toContainText('Alice — $1,325')
    await expect(selectors.players(page)).toContainText('Bob — $1,475')
    await expect(page.getByRole('tab', { name: 'Game' })).toHaveAttribute('aria-selected', 'true')
  })

  test('runs an auction and awards the property to the highest bidder', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.pass()

    const auction = selectors.auction(page)
    await expect(auction).toBeVisible()
    await expect(auction).toHaveAttribute('aria-modal', 'true')
    await auction.getByLabel(/Your offer/).fill('100')
    await auction.getByRole('button', { name: 'Raise offer' }).click()
    await expect(auction).toContainText('$100')
    await auction.getByRole('button', { name: 'Drop out' }).click()

    await expect(auction).toHaveCount(0)
    await expect(selectors.players(page)).toContainText('Alice — $1,400')
    await expect(selectors.players(page)).toContainText('Baltic Avenue')
  })

  test('proposes and accepts a trade after the full-screen hand-over', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.panel__trade-launch').click()

    const form = page.locator('.panel__trade').filter({ has: page.locator('form') })
    await expect(form).toBeVisible()
    await form.locator('select').first().selectOption('2')
    await form.locator('#trade-offer-cash').fill('100')
    await form.getByRole('button', { name: /review.*send/i }).click()

    const handover = page.getByRole('dialog', { name: /trade/i })
    await expect(handover).toBeVisible()
    await expect(handover.locator('[data-trade-private="true"]')).toBeVisible()
    await expect(handover).not.toContainText('100')
    await handover.getByRole('button', { name: /Bob.*Continue/i }).click()
    await expect(handover).toContainText('$100')
    await handover.getByRole('button', { name: 'Accept trade' }).click()

    await expect(handover).toHaveCount(0)
    await expect(selectors.players(page)).toContainText('Alice — $1,400')
    await expect(selectors.players(page)).toContainText('Bob — $1,600')
  })

  test('keeps debt settlement actions visible in the full-height debt sheet', async ({ game, page }) => {
    // The E2E fixture currently seeds dice, cards and ownership, but not player cash
    // or development. Keep this workflow explicit until a legal deterministic setup
    // can create an outstanding debt without mutating application internals.
    test.skip(true, 'Needs a deterministic debt-state fixture (starting cash/development).')
    await game.startGame()
    const debt = page.locator('[data-game-sheet="debt"]')
    await expect(debt).toBeVisible()
    await expect(debt).toHaveAttribute('aria-modal', 'true')
    await expect(debt.getByRole('button', { name: /settle/i })).toBeVisible()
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
  await expect(page.locator('.mobile-action-bar')).toBeVisible()
})
