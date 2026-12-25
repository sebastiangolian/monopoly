import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// A computer's turn on a phone: the action bar keeps its size, offers no move for the computer,
// and computers do not make people wait while they bid only against each other.

const locales = ['en', 'pl', 'es'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    for (const key of ['monopoly.game.save', 'monopoly-last-setup', 'monopoly-computer-turn-speed']) localStorage.removeItem(key)
  })
})

async function startAgainstComputers(page: Page, locale: string, computers: number) {
  await page.goto('/')
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
  if (computers === 2) await page.locator('.setup__add-player').tap()
  for (let index = 1; index <= computers; index++) await page.locator(`input[name="player-controller-${index}"][value="computer"]`).check()
  await page.locator('.setup__start').tap()
}

const barHeight = (page: Page) => page.locator('.mobile-action-bar').evaluate((bar) => bar.getBoundingClientRect().height)

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // The person pays Income Tax, so the turn goes straight to End turn.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

      test('the action bar keeps its size and holds only pause and skip', async ({ game, page }) => {
        void game // installs the deterministic dice before the app loads
        await startAgainstComputers(page, locale, 1)
        const own = await barHeight(page)
        for (let step = 0; step < 2; step++) await page.locator('.mobile-action-bar__actions > button').first().tap()

        const bar = page.locator('.mobile-action-bar--computer')
        await bar.locator('.mobile-action-bar__pause').tap()
        await expect(bar.locator('.mobile-action-bar__pause')).toHaveAttribute('aria-pressed', 'true')
        await expect(bar.locator('.mobile-action-bar__actions > button'), 'pause and skip, no move').toHaveCount(2)
        expect(Math.abs(await barHeight(page) - own)).toBeLessThanOrEqual(2)
        const layout = await page.evaluate(() => {
          const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          return {
            tabsCovered: rect('.mobile-panel-tabs').top < rect('.mobile-action-bar').bottom - 1,
            cut: Array.from(document.querySelectorAll('.mobile-action-bar__actions > button')).some((button) => button.scrollWidth > button.clientWidth + 1),
            overflow: document.documentElement.scrollWidth > window.innerWidth,
          }
        })
        expect(layout).toEqual({ tabsCovered: false, cut: false, overflow: false })
      })
    })
  }
}

test.describe('computers only', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2], playerPositions: [36, 0, 0] } })

  test('an auction is settled at once after the person drops out', async ({ game, page }) => {
    void game
    await startAgainstComputers(page, 'en', 2)
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').tap()
    const auction = page.locator('[data-game-sheet="auction"]')
    await auction.locator('.panel__auction-drop').tap()
    // Boardwalk takes the computers well over ten bids, which used to be 0.6 s each.
    await expect(auction).toHaveCount(0, { timeout: 2_500 })
  })
})

test.describe('a drawn card', () => {
  // 3 + 4 lands on Chance.
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [3, 4] } })

  test('lies on the board above the action bar and can be put away', async ({ game, page }) => {
    void game
    await startAgainstComputers(page, 'en', 1)
    await page.locator('.mobile-action-bar__actions > button').first().tap()
    await expect(page.locator('.card-draw')).toBeVisible()
    const layout = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      return { cards: rect('.player-hud').bottom, top: rect('.card-draw__text').top, bottom: rect('.card-draw__text').bottom, bar: rect('.mobile-action-bar').top }
    })
    expect(layout.top, JSON.stringify(layout)).toBeGreaterThanOrEqual(layout.cards)
    expect(layout.bottom, JSON.stringify(layout)).toBeLessThanOrEqual(layout.bar)
    await page.locator('.card-draw .panel__notice-close').tap()
    await expect(page.locator('.card-draw')).toHaveCount(0)
  })
})

test.describe('what a computer did', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2, 1, 2, 1, 2] } })

  test('is told with its name once', async ({ page, game }) => {
    void game // installs the dice before the app loads
    await page.goto('/')
    await page.locator('input[name="player-controller-1"][value="computer"]').check()
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.locator('[data-game-sheet="purchase"] button').first().click()
    await page.getByRole('button', { name: 'End turn' }).click()
    // The computer lands on the same street and pays the first player.
    await expect(page.locator('.game-notification').filter({ hasText: 'rent' })).toContainText(/^Leo paid \$4 rent/, { timeout: 10_000 })
  })
})
