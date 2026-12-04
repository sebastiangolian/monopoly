import { test, expect } from './fixtures'
async function startFourPlayers(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.getByLabel('Players').selectOption('4')
  for (const [index, name] of ['Alice', 'Bob', 'Carol', 'Dave'].entries()) {
    await page.getByLabel(`Player ${index + 1} name`).fill(name)
  }
  await page.locator('input[name="player-controller-1"][value="computer"]').check()
  await page.locator('input[name="player-controller-3"][value="computer"]').check()
  await page.getByRole('button', { name: 'Start game' }).click()
}

async function expectTokensDoNotCoverContent(space: import('@playwright/test').Locator) {
  const tokens = space.locator('.space__tokens .token')
  await expect(tokens).toHaveCount(4)
  const name = space.locator('.space__name')
  const tokenBoxes = await tokens.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
  }))
  const contentBoxes = await Promise.all([name, space.locator('.space__note')].map((element) => element.boundingBox()))
  expect(contentBoxes[0]).not.toBeNull()
  for (const token of tokenBoxes) {
    for (const content of contentBoxes.filter((box): box is NonNullable<typeof box> => box !== null)) {
      expect(token.right <= content.x || token.left >= content.x + content.width ||
        token.bottom <= content.y || token.top >= content.y + content.height).toBe(true)
    }
  }
}

test.describe('player token visibility', () => {
  test('four human and computer players share one space without covering its name at mobile and desktop widths', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false,
        value: { playerPositions: [1, 1, 1, 1] },
      })
    })
    await startFourPlayers(page)
    const space = page.locator('.space').filter({ hasText: 'Mediterranean Avenue' })
    await expect(space.locator('.token')).toHaveCount(4)
    await expect(space.locator('.space__token-controller')).toHaveCount(2)
    await expect(space.locator('.token[aria-label*="Computer"]')).toHaveCount(2)

    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
      await page.setViewportSize(viewport)
      await expectTokensDoNotCoverContent(space)
      await page.screenshot({ path: `test-results/player-tokens-${viewport.width}.png`, fullPage: true })
    }
  })

  const groups = [
    ['brown', 1], ['lightBlue', 6], ['pink', 11], ['orange', 16],
    ['red', 21], ['yellow', 26], ['green', 31], ['darkBlue', 37],
  ] as const

  for (const [group, index] of groups) {
    test(`tokens and ownership markers remain identifiable on the ${group} group`, async ({ page }) => {
      await page.addInitScript((fixture: { playerPositions: number[]; propertyOwners: Record<number, number> }) => {
        Object.defineProperty(window, '__MONOPOLY_E2E__', {
          configurable: false,
          value: fixture,
        })
      }, {
        playerPositions: [index, index, index, index],
        propertyOwners: { [index]: 1 },
      })
      await startFourPlayers(page)

      const space = page.locator('.space').nth(index)
      await expect(space).toHaveClass(new RegExp(`space--group-${group}`))
      await expect(space.locator('.token')).toHaveCount(4)
      await expect(space.locator('.space__ownership')).toHaveAttribute('data-owner-number', '2')
      await expect(space.locator('.space__ownership')).toHaveAttribute('aria-label', /Bob/)
      const tokenBoxes = await space.locator('.token').evaluateAll((elements) => elements.map((element) => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom }
      }))
      const name = await space.locator('.space__name').boundingBox()
      const price = await space.locator('.space__note').boundingBox()
      expect(name).not.toBeNull()
      expect(price).not.toBeNull()
      for (const token of tokenBoxes) {
        for (const content of [name!, price!]) {
          expect(token.right <= content.x || token.x >= content.x + content.width ||
            token.bottom <= content.y || token.y >= content.y + content.height).toBe(true)
        }
      }
    })
  }
})
