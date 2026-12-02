import { test, expect } from './fixtures'
import { selectors } from './selectors'

const identityOrder = Array.from({ length: 16 }, (_, index) => index)
const orderWithFirst = (first: number) => [
  first,
  ...identityOrder.filter((index) => index !== first),
]

test.describe('property purchase and rent', () => {
  test.use({ e2eConfig: { dice: [2, 3, 2, 3] } })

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

    // A solvent player pays rent immediately; the debt UI is only for unpaid obligations.
    await expect(selectors.players(page)).toContainText('Alice — $1325')
    await expect(selectors.players(page)).toContainText('Bob — $1475')
  })
})

test.describe('Chance cards', () => {
  test.use({ e2eConfig: { dice: [3, 4], cardOrder: { chance: orderWithFirst(6) } } })

  test('draws and executes a Chance cash card', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await expect(selectors.card(page, 'chance').locator('.card-draw__text')).toHaveText('Bank pays you a dividend of $50.')
    await expect(selectors.card(page, 'chance').locator('.card-draw__outcome')).toContainText('$50')
    await expect(selectors.players(page)).toContainText('Alice — $1550')
  })
})

test.describe('Community Chest cards', () => {
  test.use({ e2eConfig: { dice: [1, 1], cardOrder: { communityChest: orderWithFirst(1) } } })

  test('draws a Community Chest card and applies its cash effect', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await expect(selectors.card(page, 'communityChest').locator('.card-draw__text')).toHaveText('Bank error in your favour. Collect $200.')
    await expect(selectors.card(page, 'communityChest').locator('.card-draw__outcome')).toContainText('$200')
    await expect(selectors.players(page)).toContainText('Alice — $1700')
  })
})

test.describe('Jail card flow', () => {
  test.use({ e2eConfig: { dice: [3, 4, 1, 2], cardOrder: { chance: orderWithFirst(9) } } })

  test('executes a Chance card that sends the player to Jail', async ({ game, page }) => {
    await game.startGame()
    await game.roll()

    await expect(selectors.card(page, 'chance').locator('.card-draw__text')).toHaveText(
      'Go to Jail. Do not pass GO, do not collect $200.',
    )
    await expect(selectors.actions(page)).toContainText('End turn')

    // Jail status takes effect on Alice's next turn, after Bob completes his turn.
    await game.endTurn()
    await game.roll()
    await game.buy()
    await game.endTurn()

    await expect(selectors.turn(page)).toContainText("Alice's turn")
    await expect(page.getByText(/In Jail — bail \$50/)).toBeVisible()
    await expect(selectors.actions(page)).toContainText('Pay $50 bail')
    await expect(selectors.actions(page)).toContainText('Roll for doubles')
  })
})
