import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { openPlayers } from './helpers'
import { changePlayerTexts } from '../src/i18n/changePlayer'
import { getUi } from '../src/i18n/ui'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const act = '.mobile-action-bar__actions > button'
const players = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.players.map(({ name, controller, difficulty }: { name: string; controller: string; difficulty: string | null }) => [name, controller, difficulty]))

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'pl', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = changePlayerTexts[locale]
    const ui = getUi(locale)
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [1, 2, 3, 5, 1, 3], propertyOwners: { 6: 0, 8: 0, 9: 0, 11: 1 } } })

    test('a computer takes over for somebody who leaves, and gives the seat back', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__player-name').first().fill('Aleksandra Konstancja')
      await page.locator('.setup__player-name').nth(1).fill('Jan')
      await page.locator('.setup__start').click()

      // The player leaves in the middle of the turn.
      await page.locator(act).first().click()
      await page.locator('[data-game-sheet="purchase"] button').first().click()
      await page.locator('#mobile-tab-players').click()
      await openPlayers(page)
      const change = page.locator('.change-player__open')
      await expect(change).toHaveCount(2)
      const list = page.locator('.panel__players')
      expect(await list.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `test-results/change-players-${width}.png` })
      await change.first().click()
      const dialog = page.locator('dialog.change-player')
      await expect(dialog).toBeInViewport({ ratio: 1 })
      await dialog.getByText(ui.computerPlayer, { exact: true }).click()
      await dialog.locator('select').selectOption('hard')
      expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
      expect(await dialog.locator('.setup__segmented label').evaluateAll((labels) => labels.map((label) => {
        const box = label.getBoundingClientRect(), text = label.querySelector('span')!.getBoundingClientRect()
        return text.left >= box.left && text.right <= box.right
      }))).toEqual([true, true])
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('dialog.change-player'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/change-player-${width}.png` })
      await dialog.locator('button[type="submit"]').click()
      await expect(dialog).toHaveCount(0)
      await expect(change.first()).toBeFocused()
      await expect.poll(async () => (await players(page))[0]).toEqual(['Aleksandra Konstancj', 'computer', 'hard'])

      // The computer ends the turn; then the last person cannot leave as well.
      await expect(page.locator('.player-hud [aria-current="true"], .player-hud .is-current').first()).toContainText('Jan', { timeout: 15_000 })
      await change.nth(1).click()
      await expect(dialog.locator('input[value="computer"]')).toBeDisabled()
      await expect(dialog.getByText(t.lastPerson)).toBeVisible()
      await page.screenshot({ path: `test-results/change-last-${width}.png` })
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // Somebody else sits down in place of the computer, but not with a name in use.
      await change.first().click()
      await dialog.locator('input[type="text"]').fill('jan')
      await page.keyboard.press('Enter')
      await expect(dialog.getByRole('alert')).toHaveText(t.nameTaken)
      expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
      await dialog.getByText(ui.humanPlayer, { exact: true }).click()
      await dialog.locator('input[type="text"]').fill('Ola')
      await page.keyboard.press('Enter')
      await expect(page.locator('.player-hud')).toContainText('Ola')
      expect(await players(page)).toEqual([['Ola', 'human', null], ['Jan', 'human', null]])
      await page.locator('#mobile-tab-log').click()
      // The older lines tell about Ola as well, so the log says who that was.
      await expect(page.locator('.game-log')).toContainText(t.logRenamed.replace('{previous} ', '').replace('{name}', 'Ola'))
      await expect(page.locator('.game-log')).toContainText(t.logPerson.replace('{name}', 'Ola'))
      await page.reload()
      await page.getByRole('button', { name: ui.resumeGame }).click()
      await expect(page.locator('.player-hud')).toContainText('Ola')
    })
  })
}

test.describe('a computer that is thinking', () => {
  test('waits while the form is open', async ({ page }) => {
    await page.goto('/')
    await page.locator('.setup__segmented').first().locator('label').last().click()
    await page.locator('.setup__start').click()
    await page.locator('#mobile-tab-players').click()
    await openPlayers(page)
    await page.locator('.change-player__open').first().click()
    const events = () => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.events.length)
    const before = await events()
    await page.waitForTimeout(2_500)
    expect(await events()).toBe(before)
    await page.keyboard.press('Escape')
    await expect.poll(events).toBeGreaterThan(before)
  })
})

test.describe('while something else happens', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })

  test('the form closes when another window opens a different game', async ({ page, context }) => {
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('#mobile-tab-players').click()
    await openPlayers(page)
    await page.locator('.change-player__open').first().click()
    await page.locator('dialog.change-player input[type="text"]').fill('Zoe')
    const other = await context.newPage()
    await other.goto('/')
    await other.locator('.setup--saved > button').nth(1).click()
    await other.locator('.setup__player-name').first().fill('Kim')
    await other.locator('form.setup .setup__start').click()
    await expect(page.locator('.player-hud')).toContainText('Kim')
    await expect(page.locator('dialog.change-player')).toHaveCount(0)
  })

  test('the form stays while another window plays the same game on', async ({ page, context }) => {
    await page.goto('/')
    await page.locator('.setup__start').click()
    const other = await context.newPage()
    await other.goto('/')
    await other.locator('.setup--saved .setup__start').click()
    await page.locator('#mobile-tab-players').click()
    await openPlayers(page)
    await page.locator('.change-player__open').first().click()
    const name = page.locator('dialog.change-player input[type="text"]')
    await name.fill('Zoe')
    const events = () => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.events.length)
    const before = await events()
    await other.locator('.mobile-action-bar__actions > button').first().click()
    await expect.poll(events).toBeGreaterThan(before)
    await page.waitForTimeout(500)
    await expect(name).toHaveValue('Zoe')
    await page.keyboard.press('Enter')
    await expect(page.locator('.player-hud')).toContainText('Zoe')
    expect(await events()).toBeGreaterThan(before + 1)
  })

  test.describe('a piece on the move', () => {
    test.use({ e2eConfig: { dice: [1, 2] } })
    test('the keyboard stays in the form', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.locator('#mobile-tab-players').click()
      await openPlayers(page)
      await page.locator(act).first().click()
      await page.locator('.change-player__open').first().click()
      // The piece arrives, and the decision to buy opens behind the form.
      await expect(page.locator('[data-game-sheet="purchase"]')).toHaveCount(1, { timeout: 10_000 })
      const dialog = page.locator('dialog.change-player')
      await dialog.locator('input[type="text"]').focus()
      await page.keyboard.press('Tab')
      await expect(dialog.locator('input[value="human"]')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(dialog.locator('button[type="submit"]')).toBeFocused()
    })
  })

  test.describe('a card on the table', () => {
    // 3 + 4: Chance, with "Advance to Boardwalk" on top.
    test.use({ e2eConfig: { dice: [3, 4], cardOrder: { chance: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] } } })
    test('a computer that takes over reads it and goes on', async ({ game, page }) => {
      void game
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.locator('#mobile-tab-players').click()
      await openPlayers(page)
      await page.locator(act).first().click()
      await page.locator('.change-player__open').first().click()
      await expect(page.locator('.card-draw')).toHaveCount(1, { timeout: 10_000 })
      await page.locator('dialog.change-player').getByText('Computer', { exact: true }).click()
      await page.locator('dialog.change-player button[type="submit"]').click()
      await expect(page.locator('.player-hud .is-current, .player-hud [aria-current="true"]').first()).toContainText('Player 2', { timeout: 20_000 })
    })
  })
})
