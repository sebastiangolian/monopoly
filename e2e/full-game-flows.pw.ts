import { test, expect } from './fixtures'
import { selectors } from './selectors'

test('sets up players, buys a railroad and charges rent on the next visit', async ({ game, page }) => {
  await game.startGame({ players: ['Alice', 'Bob'] })

  await expect(selectors.turn(page)).toContainText("Alice's turn")
  await game.roll()
  await expect(selectors.button(page, 'Buy Reading Railroad ($200)')).toBeVisible()
  await game.buy()
  await expect(selectors.players(page)).toContainText('Reading Railroad')
  await expect(selectors.actions(page)).toContainText('End turn')

  await game.endTurn()
  await expect(selectors.turn(page)).toContainText("Bob's turn")
  await game.roll()

  await expect(page.getByText('Outstanding amount: $25')).toBeVisible()
  await expect(selectors.button(page, 'Settle debt — $25')).toBeEnabled()
  await game.clickButton('Settle debt — $25')
  await expect(selectors.players(page)).toContainText('Alice — $1525')
  await expect(selectors.players(page)).toContainText('Bob — $1475')
})

test('draws and executes a Chance card', async ({ game, page }) => {
  await page.addInitScript(() => {
    window.__MONOPOLY_E2E__!.cardOrder = {
      chance: [6, ...Array.from({ length: 16 }, (_, index) => index).filter((index) => index !== 6)],
      communityChest: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
    }
  })
  await game.startGame()
  await game.roll()
  await expect(page.locator('.card-draw--chance .card-draw__text')).toHaveText('Bank pays you a dividend of $50.')
  await expect(page.locator('.card-draw--chance .card-draw__outcome')).toContainText('$50')
  await expect(selectors.players(page)).toContainText('Alice — $1550')
})

test('draws a Community Chest card and applies its cash effect', async ({ game, page }) => {
  await page.addInitScript(() => {
    window.__MONOPOLY_E2E__!.cardOrder = {
      chance: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
      communityChest: [1, ...Array.from({ length: 16 }, (_, index) => index).filter((index) => index !== 1)],
    }
  })
  await game.startGame()
  await game.roll()
  await expect(page.locator('.card-draw--communityChest .card-draw__text')).toHaveText('Bank error in your favour. Collect $200.')
  await expect(page.locator('.card-draw--communityChest .card-draw__outcome')).toContainText('$200')
  await expect(selectors.players(page)).toContainText('Alice — $1700')
})

test('executes a Chance card that sends the player to Jail', async ({ game, page }) => {
  await page.addInitScript(() => {
    window.__MONOPOLY_E2E__!.cardOrder = {
      chance: [9, ...Array.from({ length: 16 }, (_, index) => index).filter((index) => index !== 9)],
      communityChest: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
    }
  })
  await game.startGame()
  await game.roll()

  await expect(page.locator('.card-draw--chance .card-draw__text')).toHaveText(
    'Go to Jail. Do not pass GO, do not collect $200.',
  )
  await expect(page.getByText(/In Jail — bail \$50/)).toBeVisible()
  await expect(selectors.actions(page)).toContainText('Pay $50 bail')
  await expect(selectors.actions(page)).toContainText('Roll for doubles')
})
