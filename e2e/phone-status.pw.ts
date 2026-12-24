import { test, expect } from './fixtures'

// On phones a card above the board shows every player's cash, and the board centre the turn, the space, the dice and the latest event.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      // 1 + 3 lands on Income Tax: no decision, and the cash changes.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

      test('four players fit above the board and the board centre keeps clear of the spaces', async ({ game, page }) => {
        void game // installs the deterministic dice before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('.setup__add-player').click()
          await page.locator('.setup__add-player').click()
          await page.locator('form.setup input[type="text"]').first().fill('Aleksandra Konstancja')
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          await page.locator('.mobile-action-bar__actions > button').first().click()
          await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
          const status = page.locator('.phone-status')
          await expect(page.locator('.player-hud').getByRole('listitem'), label).toHaveCount(4)
          await expect(status.locator('.die').nth(1), label).toHaveAttribute('data-value', '3')
          await expect(page.locator('.game-notification'), label).toBeVisible()

          const layout = await page.evaluate(() => {
            const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
            const centre = rect('.board__center')
            const status = document.querySelector('.phone-status')!
            const parts = Array.from(status.children).map((child) => child.getBoundingClientRect()).filter((part) => part.width > 0)
            return {
              inside: parts.every((part) => part.left >= centre.left && part.right <= centre.right && part.top >= centre.top && part.bottom <= centre.bottom),
              diceCovered: rect('.game-notification').top < rect('.phone-status .dice').bottom,
              amountsCut: Array.from(document.querySelectorAll('.player-hud__cash')).some((amount) => amount.scrollWidth > amount.clientWidth + 1),
            }
          })
          expect(layout, label).toEqual({ inside: true, diceCovered: false, amountsCut: false })

          // A gain or loss fades out of its card; half faded text has no contrast to measure.
          await expect(page.locator('.player-hud__change')).toHaveCount(0)
          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          for (const part of ['.phone-status', '.player-hud']) {
            const audit = await page.evaluate((selector) => (window as unknown as AxeWindow).axe.run(selector), part)
            expect(audit.violations.map((violation) => violation.id), `${label}: ${part}`).toEqual([])
          }
        }
      })
    })
  }
}

test.describe('the dice on the table', () => {
  test.use({ viewport: { width: 412, height: 780 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 4], propertyOwners: { 6: 1 } } })

  test('a tap on the dice rolls them, and the card shows the space and its rent', async ({ game, page }) => {
    await game.startGame()
    const card = page.locator('.phone-space-card')
    await expect(card).toContainText('GO')
    await expect(page.locator('.phone-status__roll-hint')).toHaveText('Tap the dice to roll')
    await page.locator('.phone-status .dice').tap({ force: true })
    await expect(page.locator('.phone-status .die').nth(1)).toHaveAttribute('data-value', '4')
    await expect(card).toContainText('Oriental Avenue', { timeout: 8_000 })
    await expect(card).toContainText('Bob')
    await expect(card).toContainText('Rent: $6')
    // The turn is over: the dice only show the last roll.
    await expect(page.locator('.phone-status__roll-target')).toHaveCount(0)
  })

  test('the cube turns the rolled number to the player', async ({ game, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await game.startGame()
    await game.roll()
    // The face nearest to the player is the largest one drawn on the screen.
    const front = await page.locator('.phone-status .die').evaluateAll((dice) => dice.map((die) => {
      const area = (face: Element) => { const box = face.getBoundingClientRect(); return box.width * box.height }
      const facing = Array.from(die.querySelectorAll('.die__face')).map((face) => ({ pips: face.children.length, matrix: 0, area: area(face), element: face }))
      const cube = die.getBoundingClientRect()
      const top = document.elementFromPoint(cube.left + cube.width / 2, cube.top + cube.height / 2)?.closest('.die__face')
      return { value: die.getAttribute('data-value'), front: top ? top.children.length : facing.sort((a, b) => b.area - a.area)[0].pips }
    }))
    expect(front).toEqual([{ value: '2', front: 2 }, { value: '4', front: 4 }])
  })
})

test.describe('phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, e2eConfig: { dice: [1, 3] } })

  test('the dice are visible beside the panel', async ({ game, page }) => {
    await game.startGame()
    await game.roll()
    await expect(page.locator('.phone-status .die').first()).toBeVisible()
    await expect(page.locator('.phone-status .die').first()).toHaveAttribute('data-value', '1')
    await expect(page.getByRole('list', { name: 'Players’ cash' })).toHaveCount(1)
  })
})
