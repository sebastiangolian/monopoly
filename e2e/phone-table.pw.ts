import { test, expect } from './fixtures'

// The table in the middle of the board: dice that look like dice before the first roll, and the card piles where they fit.

// 1 + 3 lands on Income Tax: a message of two lines and no decision.
test.use({ hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

for (const { width, height, piles } of [{ width: 430, height: 932, piles: 2 }, { width: 412, height: 780, piles: 2 }, { width: 390, height: 745, piles: 2 }, { width: 390, height: 700, piles: 2 }, { width: 360, height: 640, piles: undefined }, { width: 360, height: 560, piles: undefined }, { width: 844, height: 390, piles: 0 }]) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } })
    test('dice show pips before the first roll and nothing on the table overlaps', async ({ game, page }) => {
      void game // installs the deterministic state before the app loads
      await page.goto('/')
      for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
      for (const [index, name] of ['Aleksandra', 'Maksymilian', 'Konstancja', 'Bartholomew'].entries()) await page.locator('.setup__player-name').nth(index).fill(name)
      await page.locator('.setup__start').tap()
      const dice = page.locator('.phone-status__dice')
      await expect(dice).toHaveAttribute('data-rolled', 'false')
      await expect(dice.locator('.die').first().locator('.die__pip')).toHaveCount(21)
      // On a low table the news and the font decide whether there is room for them.
      if (piles !== undefined) await expect(page.locator('.card-pile').filter({ visible: true })).toHaveCount(piles)

      const findOverlaps = () => page.locator('.phone-status').evaluate((table) => {
        const parts = ['.phone-status__head', '.phone-space-card', '.phone-status__roll', '.card-pile', '.phone-status__event']
          .flatMap((selector) => Array.from(table.querySelectorAll(selector), (part) => ({ selector, box: part.getBoundingClientRect() })))
          .filter(({ box }) => box.width > 0)
        return parts.flatMap((a, index) => parts.slice(index + 1)
          .filter((b) => Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1)
          .map((b) => `${a.selector} over ${b.selector}`))
      })
      expect(await findOverlaps()).toEqual([])
      // The cards above the board already name the players.
      await expect(page.locator('.phone-status__event')).not.toContainText('Maksymilian')
      const cardCut = () => page.locator('.phone-space-card').evaluate((card) => card.scrollHeight - card.clientHeight)
      expect(await cardCut(), 'the space card is cut').toBeLessThanOrEqual(1)

      await page.locator('.mobile-action-bar__actions > button').first().tap()
      await expect(page.locator('.phone-space-card')).toContainText('Income Tax', { timeout: 8_000 })
      expect(await findOverlaps(), 'after a roll').toEqual([])
      expect(await cardCut(), 'the space card is cut after a roll').toBeLessThanOrEqual(1)
    })
  })
}

for (const viewport of [{ width: 640, height: 360 }, { width: 844, height: 390 }, { width: 360, height: 560 }]) {
  test.describe(`a long owner's name at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, e2eConfig: { propertyOwners: { 11: 1 }, playerPositions: [8, 3], dice: [1, 2] } })
    test('does not push the space card out of its frame', async ({ game, page }) => {
      void game // installs the deterministic state before the app loads
      await page.goto('/')
      await page.locator('.setup__player-name').nth(1).fill('Aleksandra Konstancja')
      await page.locator('.setup__start').tap()
      await page.locator('.mobile-action-bar__actions > button').first().tap()
      const card = page.locator('.phone-space-card')
      await expect(card.locator('.phone-space-card__owner')).toBeVisible({ timeout: 8_000 })
      expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
    })
  })
}
