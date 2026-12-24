import { test, expect } from './fixtures'

// Decisions on a phone are cards: a title deed with the whole colour group, and Chance cards that are put away.

test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }) })

test.describe('title deed', () => {
  // 2 + 4 lands on Oriental Avenue; Bob already owns the next light blue street.
  test.use({ e2eConfig: { dice: [2, 4], propertyOwners: { 8: 1 } } })

  test('shows who owns the rest of the group and the price on the button', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    const deed = page.getByRole('dialog', { name: 'Buy property' })
    const group = deed.getByRole('list', { name: 'Spaces that belong together' })
    await expect(group.getByRole('listitem')).toHaveText(['Oriental Avenue: None (available)', 'Vermont Avenue: Bob', 'Connecticut Avenue: None (available)'])
    await expect(deed.getByRole('button', { name: 'Buy property' })).toContainText('$100')
    const colours = await deed.locator('.panel__auction-property-name').evaluate((name) => ({
      name: getComputedStyle(name).backgroundColor,
      board: getComputedStyle(document.querySelectorAll('.space')[6].querySelector('.space__band')!).backgroundColor,
    }))
    expect(colours.name, 'the name stands on the colour of its street').toBe(colours.board)
  })
})

test.describe('debt', () => {
  test.use({ e2eConfig: { dice: [1, 2], playerPositions: [36, 0], playerCash: [5, 1500], propertyOwners: { 39: 1 } } })

  test('shows the debtor and the creditor on both ends of the arrow', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    const debt = page.locator('[data-game-sheet="debt"]')
    await expect(debt.locator('.money-transfer__party')).toHaveCount(2)
    const layout = await debt.evaluate((sheet) => {
      const [from, to] = Array.from(sheet.querySelectorAll('.money-transfer__party')).map((party) => party.getBoundingClientRect())
      const [debtor, creditor] = Array.from(sheet.querySelectorAll(':scope > p:not(.panel__debt-context, .panel__debt-amount)')).map((text) => text.getBoundingClientRect())
      return { oneRow: Math.abs(debtor.top - creditor.top) < 2, below: debtor.top >= from.bottom && creditor.top >= to.bottom, order: debtor.left < creditor.left }
    })
    expect(layout).toEqual({ oneRow: true, below: true, order: true })
  })
})
