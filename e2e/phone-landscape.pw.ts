import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// A phone on its side: the board fills the height on the left, everything else shares the right column.

type AxeWindow = {
  axe: { run: (context: Document) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 844, height: 390 }, { width: 932, height: 430 }, { width: 667, height: 375 }, { width: 568, height: 320 }] as const

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

const measure = (page: Page, right: string) => page.evaluate((selector) => {
  const board = document.querySelector('.board')!.getBoundingClientRect()
  const beside = document.querySelector(selector)!.getBoundingClientRect()
  return {
    board: Math.round(board.width), boardTop: Math.round(board.top), boardBottom: Math.round(board.bottom), boardRight: Math.round(board.right),
    besideLeft: Math.round(beside.left), besideRight: Math.round(beside.right),
    width: innerWidth, height: innerHeight,
    pageOverflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
  }
}, right)

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })

      test('a turn is played beside a full-height board', async ({ game, page }) => {
        void game // installs the deterministic dice before the app loads
        for (const edition of editions) {
          const label = `${viewport.width}x${viewport.height} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__start').tap()

          const start = await measure(page, '.mobile-action-bar')
          const context = `${label}: ${JSON.stringify(start)}`
          expect(start.board, context).toBeGreaterThanOrEqual(Math.min(viewport.height - 12, Math.floor(viewport.width * 0.52) - 4))
          expect(start.boardBottom, context).toBeLessThanOrEqual(start.height)
          expect(start.besideLeft, context).toBeGreaterThanOrEqual(start.boardRight)
          expect(start.besideRight, context).toBeLessThanOrEqual(start.width)
          expect(start.pageOverflow, context).toBe(false)
          for (const selector of ['.header__settings-button', '.player-hud', '#mobile-tab-log']) {
            await expect(page.locator(selector), `${label}: ${selector}`).toBeInViewport({ ratio: 1 })
          }
          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run(document))
          expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])

          await page.locator('.mobile-action-bar__actions > button').first().tap()
          const sheet = page.locator('[data-game-sheet="purchase"]')
          await expect(sheet, label).toBeVisible()
          const decision = await measure(page, '[data-game-sheet="purchase"]')
          expect(decision.besideLeft, `${label}: the decision covers the board ${JSON.stringify(decision)}`).toBeGreaterThanOrEqual(decision.boardRight)
          await sheet.locator('.panel__debt-actions > button').first().tap()
          await expect(sheet, label).toHaveCount(0)

          await page.locator('#mobile-tab-properties').tap()
          await expect(page.locator('.panel__property-item'), `${label}: Properties`).toHaveCount(1)
          await expect(page.locator('.mobile-action-bar__actions > button').first(), `${label}: action on every tab`).toBeInViewport({ ratio: 1 })
        }
      })
    })
  }
}
