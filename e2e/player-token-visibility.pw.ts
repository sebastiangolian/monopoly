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

async function expectTokensDoNotCoverContent(page: import('@playwright/test').Page) {
  const tokens = page.locator('.space__tokens .token')
  await expect(tokens).toHaveCount(4)
  const name = page.locator('.space__name').first()
  const tokenBoxes = await tokens.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
  }))
  const nameBox = await name.boundingBox()
  expect(nameBox).not.toBeNull()
  for (const token of tokenBoxes) {
    expect(token.right <= nameBox!.x || token.left >= nameBox!.x + nameBox!.width ||
      token.bottom <= nameBox!.y || token.top >= nameBox!.y + nameBox!.height).toBe(true)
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
    const space = page.locator('.space').filter({ has: page.locator('.space__name', { hasText: 'Mediterranean Avenue' }) })
    await expect(space.locator('.token')).toHaveCount(4)
    await expect(space.locator('.space__token-controller')).toHaveCount(2)
    await expect(space.locator('.token[aria-label*="Computer"]')).toHaveCount(2)

    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
      await page.setViewportSize(viewport)
      await expectTokensDoNotCoverContent(page)
      await page.screenshot({ path: `test-results/player-tokens-${viewport.width}.png`, fullPage: true })
    }
  })

  test('tokens and ownership markers remain identifiable across all property colour groups', async ({ page, game }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false,
        value: {
          playerPositions: [1, 6, 11, 16],
          propertyOwners: { 1: 2, 6: 2, 11: 2, 16: 2 },
        },
      })
    })
    await startFourPlayers(game)

    for (const [index, group] of [[1, 'brown'], [6, 'lightBlue'], [11, 'pink'], [16, 'orange']] as const) {
      const space = page.locator('.space').nth(index)
      await expect(space).toHaveClass(new RegExp(`space--group-${group}`))
      await expect(space.locator('.token')).toHaveCount(1)
      await expect(space.locator('.space__ownership')).toHaveAttribute('data-owner-number', '3')
      await expect(space.locator('.space__ownership')).toHaveAttribute('aria-label', /Bob/)
      const token = await space.locator('.token').boundingBox()
      const name = await space.locator('.space__name').boundingBox()
      expect(token).not.toBeNull()
      expect(name).not.toBeNull()
      expect(token!.x + token!.width <= name!.x || token!.x >= name!.x + name!.width ||
        token!.y + token!.height <= name!.y || token!.y >= name!.y + name!.height).toBe(true)
    }
  })
})
