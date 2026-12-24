import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The dice show the new roll as soon as it is rolled, not after the token has finished moving.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [
  { width: 1440, height: 900, dice: '.board-center-actions .dice' },
  { width: 390, height: 844, dice: '.phone-status__dice' },
] as const

/** Reads the visible dice faces at the first frame the token is moving. */
async function diceWhileMoving(page: Page, selector: string) {
  await page.waitForFunction(() => document.querySelector('.token--moving'), undefined, { timeout: 5_000 })
  return page.evaluate((diceSelector) => ({
    moving: Boolean(document.querySelector('.token--moving')),
    values: Array.from(document.querySelectorAll(`${diceSelector} .die`)).map((die) => die.getAttribute('data-value')),
    pips: Array.from(document.querySelectorAll(`${diceSelector} .die`)).map((die) => (die.querySelector(`.die__face--${die.getAttribute('data-value')}`) ?? die).querySelectorAll('.die__pip').length),
  }), selector)
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    // 5 + 6 moves the token 11 spaces, long enough to read the dice mid-move.
    test.use({ viewport: { width: viewport.width, height: viewport.height }, e2eConfig: { dice: [5, 6] } })

    test('dice show the roll while the token is still moving', async ({ game, page }) => {
      void game // installs the deterministic dice before the app loads
      for (const locale of locales) {
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          const roll = viewport.width > 900
            ? page.locator('.board-center-actions__buttons button').first()
            : page.locator('.mobile-action-bar__actions button').first()
          await roll.click()
          const state = await diceWhileMoving(page, viewport.dice)
          expect(state.moving, `${label}: token stopped before the dice were read`).toBe(true)
          expect(state.values, `${label}: ${JSON.stringify(state)}`).toEqual(['5', '6'])
          expect(state.pips, `${label}: ${JSON.stringify(state)}`).toEqual([5, 6])
        }
      }
    })
  })
}
