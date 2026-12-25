import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { settled } from './helpers'

// Stage 55: the board centre is the game table with the table centred and dice in every phase.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 1440, height: 900 }, { width: 1024, height: 1366 }] as const

async function expectCentredCardWithDice(page: Page, label: string) {
  const metrics = await page.evaluate(() => {
    const centre = document.querySelector('.board__center')!.getBoundingClientRect()
    const card = document.querySelector('.phone-status')!.getBoundingClientRect()
    const dice = Array.from(document.querySelectorAll('.phone-status__dice .die'))
      .filter((die) => die.getBoundingClientRect().width > 0).length
    return {
      dx: Math.round(Math.abs(card.left + card.width / 2 - (centre.left + centre.width / 2))),
      dy: Math.round(Math.abs(card.top + card.height / 2 - (centre.top + centre.height / 2))),
      centre: Math.round(centre.width),
      dice,
    }
  })
  expect(metrics.dice, `${label}: visible dice (${JSON.stringify(metrics)})`).toBe(2)
  expect(metrics.dx, `${label}: card off centre horizontally (${JSON.stringify(metrics)})`).toBeLessThanOrEqual(metrics.centre * 0.05)
  expect(metrics.dy, `${label}: card off centre vertically (${JSON.stringify(metrics)})`).toBeLessThanOrEqual(metrics.centre * 0.05)
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ e2eConfig: { dice: Array.from({ length: 40 }, (_, index) => (index % 2 === 0 ? 1 : 2)) } })

    test('table is centred with two dice in roll, decision, auction and end-turn phases', async ({ game, page }) => {
      void game // installs the deterministic dice before the app loads
      await page.setViewportSize(viewport)
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width}x${viewport.height} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          const names = page.locator('form.setup input[type="text"]')
          await names.nth(0).fill('Anna')
          await names.nth(1).fill('Bartek')
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await expect(page.locator('.phone-status')).toBeVisible()
          await expect(page.locator('.phone-status__dice')).toHaveAttribute('data-rolled', 'false')
          await expectCentredCardWithDice(page, `${label} roll`)

          await page.locator('.mobile-action-bar__actions > button').first().click()
          const pass = page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary')
          await expect(pass).toBeVisible({ timeout: 8_000 })
          await expect(page.locator('.phone-status__dice')).toHaveAttribute('data-rolled', 'true')
          await expectCentredCardWithDice(page, `${label} decision`)

          await pass.click()
          const auction = page.locator('[data-game-sheet="auction"]')
          await expect(auction).toBeVisible()
          await expectCentredCardWithDice(page, `${label} auction`)
          for (let step = 0; step < 2 && await auction.isVisible(); step++) await (await settled(auction)).locator('.panel__auction-drop').click()
          await expect(auction).toHaveCount(0)
          await expectCentredCardWithDice(page, `${label} end turn`)
        }
      }
    })
  })
}

test.describe('reduced motion', () => {
  test.use({ e2eConfig: { dice: [1, 2] } })

  test('the dice do not animate for reduced-motion users', async ({ game, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await game.startGame()
    await game.roll()
    const dice = page.locator('.phone-status__dice')
    await expect(dice).toHaveAttribute('data-rolled', 'true')
    const animations = await dice.locator('.die__cube').evaluateAll((dies) => dies.map((die) => getComputedStyle(die).animationName))
    expect(animations).toEqual(['none', 'none'])
  })

  test('the dice animate a roll otherwise', async ({ game, page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await game.startGame()
    await game.roll()
    const dice = page.locator('.phone-status__dice')
    await expect(dice).toHaveAttribute('data-rolled', 'true')
    const animations = await dice.locator('.die__cube').evaluateAll((dies) => dies.map((die) => getComputedStyle(die).animationName))
    expect(animations).toEqual(['die-tumble', 'die-tumble-back'])
  })
})
