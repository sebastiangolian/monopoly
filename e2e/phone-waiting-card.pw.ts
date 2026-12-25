import { test, expect } from './fixtures'

// While a card waits to be read, the rest of the game waits with it and the keyboard finds the way on.

const phone = { viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true }
/** Card 0 of both decks sends the piece to GO, card 7 of Chance is "Get Out of Jail Free". */
const inOrder = Array.from({ length: 16 }, (_, index) => index)
const roll = '.mobile-action-bar__actions > button:first-child'

test.describe('out of Jail onto Chance', () => {
  test.use({ ...phone, e2eConfig: { playerPositions: [25, 0], dice: [2, 3, 1, 2, 6, 6], cardOrder: { chance: inOrder } } })
  test('the Jail sheet makes room for the card, which has the focus', async ({ game, page }) => {
    await game.startGame()
    await page.locator(roll).tap()
    await page.getByRole('button', { name: 'End turn' }).tap({ timeout: 10_000 })
    await page.locator(roll).tap()
    await page.locator('[data-game-sheet="purchase"]').getByRole('button', { name: /^Buy/ }).tap({ timeout: 10_000 })
    await page.getByRole('button', { name: 'End turn' }).tap()
    await page.locator('[data-game-sheet="jail"]').getByRole('button', { name: 'Roll for doubles' }).tap()

    const card = page.getByRole('dialog', { name: 'Chance' })
    await expect(card).toBeVisible({ timeout: 10_000 })
    await expect(card).toHaveAccessibleDescription(/Advance to GO/)
    await expect(page.locator('[data-game-sheet="jail"]')).toHaveCount(0)
    const goOn = card.getByRole('button', { name: 'Continue' })
    await expect(goOn).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(goOn, 'Tab stays with the card').toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('.board .space').nth(0).locator('.token[data-player-number="1"]')).toHaveCount(1, { timeout: 10_000 })
    await expect(page.locator('[data-game-sheet="jail"]')).toHaveCount(0)
  })
})

test.describe('a street that could be built up', () => {
  test.use({ ...phone, e2eConfig: { ownedProperties: [1, 3], dice: [3, 4], cardOrder: { chance: inOrder } } })
  test('nothing can be built or traded behind the waiting card', async ({ game, page }) => {
    await game.startGame()
    const cash = page.locator('.player-hud__cash').first()
    await page.locator(roll).tap()
    const goOn = page.locator('.card-draw').getByRole('button', { name: 'Continue' })
    await expect(goOn).toBeVisible({ timeout: 8_000 })
    const before = await cash.textContent()
    await expect(page.locator('.mobile-action-bar__trade')).toBeDisabled()
    await page.locator('#mobile-tab-properties').tap()
    await expect(page.locator('#mobile-properties-panel [data-space-index="1"]')).toBeVisible()
    const build = page.locator('#mobile-properties-panel [data-space-index="1"]').getByRole('button', { name: /house/ })
    await expect(build, 'a phone lists only what can be done now').toHaveCount(0)
    await goOn.tap()
    await expect(build).toBeVisible({ timeout: 10_000 })
    const salary = Number(before!.replace(/\D/g, '')) + 200
    await expect(cash).toHaveText(new RegExp(salary.toLocaleString('en-US')))
  })
})

test.describe('two cards in one turn', () => {
  test.use({ ...phone, e2eConfig: { dice: [1, 1, 3, 4], cardOrder: { chance: inOrder, communityChest: inOrder } } })
  test('the first card does not come back while the second moves the piece', async ({ game, page }) => {
    await game.startGame()
    const card = page.locator('.card-draw')
    for (const deck of ['Community Chest', 'Chance']) {
      await page.locator(roll).tap()
      await expect(card).toContainText(deck, { timeout: 8_000 })
      await card.getByRole('button', { name: 'Continue' }).tap()
      const shown = await page.evaluate(async () => {
        const end = performance.now() + 600
        let cards = 0
        while (performance.now() < end) {
          await new Promise(requestAnimationFrame)
          cards = Math.max(cards, document.querySelectorAll('.card-draw').length)
        }
        return cards
      })
      expect(shown, `cards after ${deck}`).toBe(0)
      await expect(page.locator('.board .space').nth(0).locator('.token[data-player-number="1"]')).toHaveCount(1, { timeout: 10_000 })
      await expect(page.locator('.token--moving')).toHaveCount(0)
    }
  })
})

test.describe('a new game after a restart', () => {
  test.use({ ...phone, e2eConfig: { dice: [3, 4], cardOrder: { chance: inOrder } } })
  test('shows its first card, although the last game had one with the same number', async ({ game, page }) => {
    await game.startGame()
    const card = page.locator('.card-draw')
    await page.locator(roll).tap()
    await card.getByRole('button', { name: 'Continue' }).tap({ timeout: 8_000 })
    await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible({ timeout: 10_000 })
    await page.evaluate(() => {
      const controls = (window as unknown as { __MONOPOLY_E2E__: { cardOrder: { chance: number[] } } }).__MONOPOLY_E2E__
      controls.cardOrder.chance = [7, ...controls.cardOrder.chance.filter((id) => id !== 7)]
    })
    await page.locator('.header__settings-button').tap()
    await page.locator('.header__restart').tap()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete this game' }).tap()
    await page.locator('.setup__start').tap()
    await page.locator(roll).tap()
    await expect(card).toContainText('Get Out of Jail Free', { timeout: 8_000 })
  })
})

test.describe('a paused computer', () => {
  test.use({ ...phone, e2eConfig: { dice: [1, 3, 3, 4], cardOrder: { chance: inOrder } } })
  test('leaves its card on the table until it goes on', async ({ game, page }) => {
    void game // installs the dice before the app loads
    await page.goto('/')
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await page.locator('.setup__start').tap()
    await page.locator(roll).tap()
    await page.getByRole('button', { name: 'End turn' }).tap({ timeout: 10_000 })
    const card = page.locator('.card-draw')
    await expect(card).toBeVisible({ timeout: 10_000 })
    await page.locator('.mobile-action-bar__pause').tap()
    await page.waitForTimeout(2_000)
    await expect(card).toBeVisible()
    await page.locator('.mobile-action-bar__pause').tap()
    await expect(card).toHaveCount(0, { timeout: 2_000 })
    await expect(page.locator('.board .space').nth(0).locator('.token[data-player-number="2"]')).toHaveCount(1, { timeout: 10_000 })
  })
})
