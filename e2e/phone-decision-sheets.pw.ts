import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// On phones the purchase, Jail and debt decisions rise from the bottom: the board centre with the
// dice and the players' cards stay in view, and nothing in the sheet needs scrolling.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

async function start(page: Page, locale: string, edition: string) {
  await page.goto('/')
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
}

const act = (page: Page) => page.locator('.mobile-action-bar__actions > button').first().click()

async function expectSheetBelowCash(page: Page, kind: string, label: string) {
  const sheet = page.locator(`[data-game-sheet="${kind}"]`)
  await expect(sheet, `${label}: ${kind} sheet`).toBeVisible()
  const layout = await page.evaluate((name) => {
    const sheet = document.querySelector<HTMLElement>(`[data-game-sheet="${name}"]`)!
    const box = sheet.getBoundingClientRect()
    return {
      cashBottom: document.querySelector('.player-hud')!.getBoundingClientRect().bottom,
      diceBottom: document.querySelector('.phone-status .dice')!.getBoundingClientRect().bottom,
      top: box.top,
      gapBelow: window.innerHeight - box.bottom,
      scrolls: sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1,
      smallButtons: Array.from(sheet.querySelectorAll('button')).filter((button) => button.getBoundingClientRect().height < 44).length,
      cutButtons: Array.from(sheet.querySelectorAll('button')).filter((button) => button.scrollWidth > button.clientWidth + 1).length,
    }
  }, kind)
  const context = `${label}: ${kind} ${JSON.stringify(layout)}`
  expect(layout.top, context).toBeGreaterThanOrEqual(layout.cashBottom)
  expect(layout.top, context).toBeGreaterThanOrEqual(layout.diceBottom)
  expect(Math.abs(layout.gapBelow), context).toBeLessThanOrEqual(1)
  expect(layout, context).toMatchObject({ scrolls: false, smallButtons: 0, cutButtons: 0 })
  await expect(page.locator('.mobile-action-bar'), `${label}: action bar behind the sheet`).toBeHidden()

  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const audit = await page.evaluate((name) => (window as unknown as AxeWindow).axe.run(`[data-game-sheet="${name}"]`), kind)
  expect(audit.violations.map((violation) => violation.id), context).toEqual([])
  return sheet
}

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.describe('purchase', () => {
        test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })
        test('shows the rents above both choices', async ({ game, page }) => {
          void game // installs the deterministic state before the app loads
          for (const edition of editions) {
            await start(page, locale, edition)
            await act(page)
            const sheet = await expectSheetBelowCash(page, 'purchase', `${viewport.width} ${locale}/${edition}`)
            await expect(sheet.locator('.rent-strip dd')).toHaveCount(6)
            await sheet.locator('.panel__debt-actions > button').first().tap()
            await expect(sheet).toHaveCount(0)
          }
        })
      })

      test.describe('Jail', () => {
        // The first player lands on Go to Jail; the second pays Income Tax; then the first decides.
        test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 3], playerPositions: [27, 0] } })
        test('offers the ways out of Jail', async ({ game, page }) => {
          void game
          for (const edition of editions) {
            await start(page, locale, edition)
            for (let step = 0; step < 4; step++) await act(page)
            await expectSheetBelowCash(page, 'jail', `${viewport.width} ${locale}/${edition}`)
          }
        })
      })

      test.describe('debt', () => {
        // The first player lands on the second player's most expensive street with almost no cash.
        test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], playerPositions: [36, 0], playerCash: [5, 1500], propertyOwners: { 39: 1, 1: 0 } } })
        test('shows what is owed and does not offer a payment the player cannot make', async ({ game, page }) => {
          void game
          for (const edition of editions) {
            const label = `${viewport.width} ${locale}/${edition}`
            await start(page, locale, edition)
            await act(page)
            const sheet = await expectSheetBelowCash(page, 'debt', label)
            const pay = sheet.locator('.panel__debt-actions > button').first()
            await expect(pay, label).toBeDisabled()
            const colours = await pay.evaluate((button) => {
              const probe = document.createElement('span')
              probe.style.color = 'var(--color-primary)'
              document.body.append(probe)
              const primary = getComputedStyle(probe).color
              probe.remove()
              return { background: getComputedStyle(button).backgroundColor, primary }
            })
            expect(colours.background, `${label}: disabled payment looks active`).not.toBe(colours.primary)

            await sheet.locator('.panel__debt-manage').tap()
            await expect(page.locator('.panel__property-item'), `${label}: the properties to mortgage or sell`).toBeInViewport({ ratio: 1 })
          }
        })
      })
    })
  }
}
