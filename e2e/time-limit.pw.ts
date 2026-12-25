import { test, expect } from './fixtures'
import { playTimeTexts } from '../src/i18n/playTime'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = playTimeTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('a game is played for an agreed time', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('input[name="game-length"][value="time"]').check()
      await expect(page.locator('input[name="time-limit"][value="60"]')).toBeChecked()
      await expect(page.locator('.setup__length-hint')).toHaveText(t.hint)
      await page.locator('input[name="time-limit"][value="120"]').check()
      expect(await page.locator('.setup__length label').evaluateAll((labels) => labels.filter((label) => label.scrollWidth > label.clientWidth).map(({ textContent }) => textContent))).toEqual([])
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.setup__length'))).violations.map(({ id }) => id)).toEqual([])
      await page.locator('.setup__length').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `test-results/length-${width}.png` })
      await page.locator('.setup__start').click()
      const status = page.locator('.phone-status__round')
      await expect(status).toHaveText(t.left.replace('{count}', '120'))

      // The turn of the first player takes the last seconds.
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { current: 0, firstPlayer: 0, round: 9, phase: 'endTurn', dice: [1, 2], playedMs: 120 * 60_000 - 50 })
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await expect(page.locator('.saved-game__edition')).toContainText(t.left.replace('{count}', '1'))
      await page.locator('.setup--saved .setup__start').click()
      await expect(status).toHaveText(t.left.replace('{count}', '1'))
      await page.waitForTimeout(600)
      await page.locator('.mobile-action-bar__actions > button').first().click()
      await expect(status).toHaveText(t.lastRound)
      await expect(page.locator('.game-notification')).toHaveText(t.log)
      expect(await status.evaluate((element) => [element.scrollWidth <= element.clientWidth, element.getBoundingClientRect().right <= innerWidth])).toEqual([true, true])
      await page.screenshot({ path: `test-results/last-round-${width}.png` })

      // The second player still has a turn; then the game is over.
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { phase: 'endTurn', dice: [1, 2] })
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      await page.waitForTimeout(600)
      await page.locator('.mobile-action-bar__actions > button').first().click()
      await expect(page.locator('.panel__game-over')).toContainText(t.ended)
      await expect(page.locator('.save-failure')).toHaveCount(0)

      // The next game has the same length.
      await page.goto('/')
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('monopoly-last-setup')!).timeLimit)).toBe(120)
    })
  })
}

test('the time of a pause does not count', async ({ page }) => {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('input[name="game-length"][value="time"]').check()
  await page.locator('.setup__player-name').nth(1).locator('xpath=ancestor::*[contains(@class,"setup__player")][1]').locator('.setup__segmented label').last().click()
  await page.locator('.setup__start').click()
  const game = () => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game)
  const goOn = async (changes: object) => {
    const save = await page.evaluate((next) => {
      const saved = JSON.parse(localStorage.getItem('monopoly.game.save')!)
      Object.assign(saved.game, next)
      return JSON.stringify(saved)
    }, changes)
    await page.goto('icon.svg')
    await page.evaluate((value) => localStorage.setItem('monopoly.game.save', value), save)
    await page.goto('/')
    await page.locator('.setup--saved .setup__start').click()
  }
  // The computer is about to end its turn.
  await goOn({ current: 1, firstPlayer: 0, phase: 'endTurn', dice: [1, 2], playedMs: 1000 })
  await page.locator('.mobile-action-bar__pause').click()
  await page.clock.runFor(4 * 60_000)
  await page.locator('.mobile-action-bar__pause').click()
  await page.clock.runFor(10_000)
  await expect.poll(async () => (await game()).current).toBe(0)
  expect((await game()).playedMs).toBeGreaterThan(1000)
  expect((await game()).playedMs).toBeLessThan(30_000)
})

test.describe('a pause that nobody ended', () => {
  // Income Tax: a turn without a decision.
  test.use({ e2eConfig: { dice: [1, 3] } })
  test('does not stop the clock of the next game', async ({ game, page }) => {
    void game
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const seat = page.locator('.setup__player').nth(1).locator('.setup__segmented').first().locator('label')
    await seat.last().click()
    await page.locator('input[name="game-length"][value="time"]').check()
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.waitForTimeout(500)
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.locator('.mobile-action-bar__pause').click()
    await page.locator('.header__settings-button').click()
    await page.locator('.header__restart').click()
    await page.getByRole('alertdialog').locator('button:not(.panel__keep-game)').first().click()
    await seat.first().click()
    await page.locator('.setup__start').click()
    await page.waitForTimeout(500)
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await page.waitForTimeout(500)
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game)
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await expect.poll(async () => (await read()).current).toBe(1)
    await expect.poll(async () => (await read()).playedMs ?? 0).toBeGreaterThan(500)
  })
})
