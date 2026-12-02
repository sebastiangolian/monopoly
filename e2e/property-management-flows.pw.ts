import { test, expect } from './fixtures'
import { selectors } from './selectors'

test.describe('building houses', () => {
  test.use({ e2eConfig: { dice: [1, 1, 1, 2] } })

  test('builds evenly across a complete colour group and updates cash and development', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.buy()
    await game.roll()
    await game.buy()

    const mediterranean = selectors.property(page, 'Mediterranean Avenue')
    const baltic = selectors.property(page, 'Baltic Avenue')
    await expect(mediterranean).toContainText('0 of 4 houses')
    await expect(baltic).toContainText('0 of 4 houses')

    await mediterranean.getByRole('button', { name: 'Build house — $50' }).click()
    await expect(mediterranean).toContainText('1 of 4 houses')
    await expect(baltic).toContainText('0 of 4 houses')
    await expect(selectors.players(page)).toContainText('Alice — $1330')

    await baltic.getByRole('button', { name: 'Build house — $50' }).click()
    await expect(baltic).toContainText('1 of 4 houses')
    await expect(selectors.players(page)).toContainText('Alice — $1280')
    await expect(selectors.properties(page)).toContainText('Bank house supply: 30 of 32 available')
  })
})

test.describe('mortgaging properties', () => {
  test.use({ e2eConfig: { dice: [1, 1, 1, 2] } })

  test('mortgages an owned property and credits its mortgage value', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.buy()
    await game.roll()
    await game.buy()
    await game.endTurn()

    const mediterranean = selectors.property(page, 'Mediterranean Avenue')
    await expect(mediterranean).toContainText('Status: Not mortgaged')
    await mediterranean.getByRole('button', { name: 'Mortgage' }).click()

    await expect(mediterranean).toContainText('Status: Mortgaged')
    await expect(mediterranean).toContainText('Unmortgage cost: $33')
    await expect(selectors.players(page)).toContainText('Alice — $1410')
  })
})

test.describe('property auctions', () => {
  test.use({ e2eConfig: { dice: [1, 2] } })

  test('awards a declined property to the highest bidder and charges the winning offer', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await game.pass()

    const auction = selectors.auction(page)
    await expect(auction).toContainText('Baltic Avenue')
    await expect(auction).toContainText('Alice')
    await expect(auction.getByLabel(/Your offer/)).toHaveValue('1')

    await auction.getByLabel(/Your offer/).fill('100')
    await auction.getByRole('button', { name: 'Raise offer' }).click()
    await expect(auction).toContainText('Current offer')
    await expect(auction).toContainText('$100')
    await expect(auction).toContainText('Bob')

    await auction.getByRole('button', { name: 'Drop out' }).click()

    await expect(auction).toHaveCount(0)
    await expect(selectors.players(page)).toContainText('Alice — $1400')
    await expect(selectors.players(page)).toContainText('Baltic Avenue')
    await expect(selectors.players(page)).toContainText('Bob — $1500')
  })
})
