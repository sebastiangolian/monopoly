import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// With a dark system setting the panels, sheets and bars of a phone are dark; the board and the cards stay paper.

type AxeWindow = Window & { axe: { run: (context: Document, options: unknown) => Promise<{ violations: { nodes: { target: string[]; failureSummary: string }[] }[] }> } }

/** 0 is black, 1 is white. */
const brightness = (page: Page, selector: string) => page.locator(selector).filter({ visible: true }).first().evaluate((element) => {
  const [red, green, blue] = getComputedStyle(element).backgroundColor.match(/[\d.]+/g)!.map(Number)
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255
})

async function expectReadable(page: Page, label: string) {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => undefined))))
  if (await page.evaluate(() => !('axe' in window))) await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const problems = await page.evaluate(async () => (await (window as unknown as AxeWindow).axe.run(document, { runOnly: ['color-contrast'] })).violations.flatMap(({ nodes }) => nodes.map((node) => `${node.target.join(' ')}: ${node.failureSummary}`)))
  expect(problems, label).toEqual([])
}

const e2eConfig = {
  propertyOwners: { 1: 0, 3: 0, 5: 1, 6: 1, 8: 1, 15: 0, 16: 0 }, buildings: { 1: 2, 3: 3 } as const, mortgagedProperties: [15],
  playerPositions: [21, 0], dice: [1, 2, 1, 2],
}

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, colorScheme: 'dark', reducedMotion: 'reduce', e2eConfig })

    test('a whole turn is dark around the board and readable', async ({ game, page }) => {
      void game // installs the owners and the dice before the app loads
      await page.goto('/')
      expect(await brightness(page, '.setup')).toBeLessThan(0.2)
      await expectReadable(page, 'new game')
      await page.locator('.setup__start').tap()

      for (const dark of ['.mobile-action-bar', '.mobile-panel-tabs']) expect(await brightness(page, dark), dark).toBeLessThan(0.2)
      for (const paper of ['.player-hud__card.is-current', '.phone-space-card', '.space--left.space--card']) expect(await brightness(page, paper), paper).toBeGreaterThan(0.7)
      await expectReadable(page, 'the board')

      for (const tab of ['players', 'properties', 'log']) {
        await page.locator(`#mobile-tab-${tab}`).tap()
        await expectReadable(page, tab)
      }
      await page.locator('#mobile-tab-game').tap()
      await page.locator('.header__settings-button').tap()
      await expectReadable(page, 'settings')
      await page.locator('.header__restart').tap()
      expect(await brightness(page, '[role="alertdialog"]')).toBeLessThan(0.2)
      await expectReadable(page, 'the restart question')
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).tap()

      await page.locator('.mobile-action-bar__trade:not(.mobile-action-bar__undo)').tap()
      await page.locator('.trade-form__partner').first().tap()
      await expectReadable(page, 'a trade')
      await page.locator('.mobile-game-sheet__close').tap()

      await page.locator('.mobile-action-bar__actions > button').first().tap()
      const purchase = page.locator('[data-game-sheet="purchase"]')
      await expect(purchase).toBeVisible({ timeout: 8_000 })
      expect(await brightness(page, '[data-game-sheet="purchase"]')).toBeLessThan(0.2)
      await expectReadable(page, 'a purchase')
      await purchase.getByRole('button', { name: /^Pass/ }).tap()
      await expectReadable(page, 'an auction')
    })
  })
}

test.describe('in Jail', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, colorScheme: 'dark', reducedMotion: 'reduce', e2eConfig: { playerPositions: [25, 0], dice: [2, 3, 1, 3] } })
  test('the bars are drawn dark on their light plate', async ({ game, page }) => {
    void game // installs the dice before the app loads
    await page.goto('/')
    await page.locator('.setup__start').tap()
    for (let turn = 0; turn < 2; turn++) {
      await page.locator('.mobile-action-bar__actions > button').first().tap()
      await page.getByRole('button', { name: 'End turn' }).tap({ timeout: 8_000 })
    }
    const figure = page.locator('.panel__jail-figure')
    await expect(figure).toBeVisible()
    expect(await brightness(page, '.panel__jail-figure')).toBeGreaterThan(0.7)
    await expect(figure).toHaveCSS('color', 'rgb(38, 51, 44)')
    await expectReadable(page, 'the Jail sheet')
  })
})

test.describe('the field of an auction', () => {
  test.use({ viewport: { width: 390, height: 740 }, colorScheme: 'dark', reducedMotion: 'reduce', e2eConfig: { dice: [1, 2] } })
  test('has a light focus line', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.locator('[data-game-sheet="purchase"]').getByRole('button', { name: /^Pass/ }).click({ timeout: 8_000 })
    await page.locator('#auction-bid').focus()
    await expect(page.locator('#auction-bid')).toHaveCSS('outline-color', 'rgb(138, 180, 255)')
  })
})

test.describe('a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', e2eConfig: { dice: [1, 2] } })
  test('follows the dark system look too, and no trade can be started while a piece moves', async ({ game, page }) => {
    await game.startGame()
    expect(await brightness(page, '.game-layout__panel')).toBeLessThan(0.2)
    await game.roll()
    await expect(page.locator('.token--moving')).toHaveCount(1)
    await expect(page.locator('.mobile-action-bar__trade:not(.mobile-action-bar__undo)')).toBeDisabled()
    await game.buy()
    await expect(page.locator('.mobile-action-bar__trade:not(.mobile-action-bar__undo)')).toBeEnabled()
  })
})
