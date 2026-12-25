import { test, expect } from './fixtures'

type AxeResult = {
  violations: Array<{ id: string; impact: string | null; nodes: Array<{ failureSummary: string | null }> }>
}

declare global {
  interface Window {
    axe: { run: (context: Document | Element, options?: { runOnly?: { type: 'tag'; values: string[] } }) => Promise<AxeResult> }
  }
}
async function startFourPlayers(page: import('@playwright/test').Page) {
  await page.goto('/')
  for (let added = 2; added < 4; added++) await page.getByRole('button', { name: 'Add player' }).click()
  for (const [index, name] of ['Alice', 'Bob', 'Carol', 'Dave'].entries()) {
    await page.getByLabel(`Player ${index + 1} name`, { exact: true }).fill(name)
  }
  await page.locator('input[name="player-controller-1"][value="computer"]').check()
  await page.locator('input[name="player-controller-3"][value="computer"]').check()
  await page.getByRole('button', { name: 'Start game' }).click()
}

type Box = { x: number; y: number; width: number; height: number }

/** The part of a content box that is visible inside its space (spaces clip overflowing text). */
function visibleWithin(content: Box, space: Box): Box | null {
  const x = Math.max(content.x, space.x)
  const y = Math.max(content.y, space.y)
  const right = Math.min(content.x + content.width, space.x + space.width)
  const bottom = Math.min(content.y + content.height, space.y + space.height)
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null
}

async function expectTokensDoNotCoverContent(space: import('@playwright/test').Locator) {
  const tokens = space.locator('.space__tokens .token')
  await expect(tokens).toHaveCount(4)
  const name = space.locator('.space__name-full:visible, .space__name-abbreviation:visible, .space__name-phone:visible').first()
  const tokenBoxes = await tokens.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
  }))
  const spaceBox = await space.boundingBox()
  expect(spaceBox).not.toBeNull()
  // The price shows only while nobody owns the space.
  const contentBoxes = await Promise.all([name, space.locator('.space__note')].map(async (element) =>
    await element.count() > 0 ? element.boundingBox() : null))
  expect(contentBoxes.some((box) => box !== null)).toBe(true)
  const visibleContent = contentBoxes
    .filter((box): box is NonNullable<typeof box> => box !== null)
    .map((box) => visibleWithin(box, spaceBox!))
    .filter((box): box is Box => box !== null)
  for (const token of tokenBoxes) {
    for (const content of visibleContent) {
      const separated = token.right <= content.x || token.left >= content.x + content.width ||
        token.bottom <= content.y || token.top >= content.y + content.height
      expect(separated, `token ${JSON.stringify(token)} overlaps content ${JSON.stringify(content)}`).toBe(true)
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
      await page.screenshot({ path: `test-results/player-tokens-${viewport.width}.png` })
    }
  })


  test('token screenshots cover mobile and desktop four-player layouts and pass axe contrast checks', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false,
        value: { playerPositions: [1, 1, 1, 1], propertyOwners: { 1: 1 } },
      })
    })
    await startFourPlayers(page)
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const space = page.locator('.space').filter({ hasText: 'Mediterranean Avenue' })
    await expect(space.locator('.token')).toHaveCount(4)
    await expect(space.locator('.space__ownership')).toBeVisible()

    const audit = await space.evaluate((element) => window.axe.run(element, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    }))
    expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])

    const contrast = await space.locator('.token, .space__ownership').evaluateAll((tokens) => {
      const luminance = (color: string) => {
        const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? []
        const [r, g, b] = channels.map((channel) => {
          const value = channel / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      return tokens.map((token) => {
        const style = getComputedStyle(token)
        const darkOutline = style.boxShadow.match(/0 0 0 1px (rgb\([^)]*\)|#[\da-f]+)/i)?.[1] ?? 'rgb(23, 23, 23)'
        const whiteOutline = style.borderTopColor
        const spaceColor = getComputedStyle(token.closest('.space')!).backgroundColor
        const contrast = (first: string, second: string) => {
          const values = [luminance(first), luminance(second)].sort((a, b) => b - a)
          return (values[0] + 0.05) / (values[1] + 0.05)
        }
        return Math.max(contrast(darkOutline, spaceColor), contrast(whiteOutline, spaceColor))
      })
    })
    expect(contrast.every((ratio) => ratio >= 3), JSON.stringify(contrast)).toBe(true)

    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
      await page.setViewportSize(viewport)
      await expectTokensDoNotCoverContent(space)
      const screenshot = await page.screenshot()
      expect(screenshot.byteLength).toBeGreaterThan(10_000)
      await page.screenshot({ path: `test-results/player-token-regression-${viewport.width}x${viewport.height}.png` })
    }
  })

  test('reduced motion disables active-token pulse and movement animations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false,
        value: { playerPositions: [1, 1, 1, 1] },
      })
    })
    await startFourPlayers(page)

    const activeToken = page.locator('.token.is-active').first()
    await expect(activeToken).toBeVisible()
    await activeToken.evaluate((token) => token.classList.add('token--moving'))
    await expect.poll(() => activeToken.evaluate((token) => getComputedStyle(token).animationName)).toBe('none')

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    expect(await activeToken.evaluate((token) => getComputedStyle(token).animationName)).toBe('token-hop')
    await activeToken.evaluate((token) => token.classList.remove('token--moving'))
    await expect.poll(() => activeToken.evaluate((token) => getComputedStyle(token).animationName))
      .toBe('phone-token-pulse')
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
      await expect(space.locator('.space__ownership')).toHaveAttribute('aria-label', /Leo/)
      const tokenBoxes = await space.locator('.token').evaluateAll((elements) => elements.map((element) => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom }
      }))
      const name = await space.locator('.space__name-full:visible, .space__name-abbreviation:visible, .space__name-phone:visible').first().boundingBox()
      // The price shows only while nobody owns the space.
      await expect(space.locator('.space__note')).toBeHidden()
      const spaceBox = await space.boundingBox()
      expect(name).not.toBeNull()
      expect(spaceBox).not.toBeNull()
      const visibleContent = [name!].map((box) => visibleWithin(box, spaceBox!)).filter((box): box is Box => box !== null)
      for (const token of tokenBoxes) {
        for (const content of visibleContent) {
          const separated = token.right <= content.x || token.x >= content.x + content.width ||
            token.bottom <= content.y || token.y >= content.y + content.height
          expect(separated, `separated=${separated}; token=${JSON.stringify(token)}; content=${JSON.stringify(content)}; group=${group}; viewport=${JSON.stringify(page.viewportSize())}`).toBe(true)
        }
      }
    })
  }
})
