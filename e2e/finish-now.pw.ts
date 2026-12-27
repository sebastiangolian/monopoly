import { test, expect } from './fixtures'
import { finishNowTexts } from '../src/i18n/finishNow'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'es', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = finishNowTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('a game ends when the players want it to', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__player-name').nth(1).fill('Aleksandra Konstancja')
      await page.locator('.setup__start').click()
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { owners: { 39: 1, 5: 0 }, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: 90 } })
        save.game.players[0].cash = 40
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()

      // The sheet lies over Settings; the properties do not.
      await page.locator('.panel__debt-manage').click()
      const open = async () => {
        await page.locator('.header__settings-button').click()
        await page.locator('.header__finish').scrollIntoViewIfNeeded()
        await page.locator('.header__finish').click()
      }
      const question = page.getByRole('alertdialog')
      await open()
      await expect(question.locator('h2')).toHaveText(t.title)
      // Who leads, and that the debt comes first.
      await expect(question).toContainText('$1,900')
      await expect(question).toContainText(t.debt.split('{player}')[0].trim())
      await expect(question.getByRole('button').last()).toBeFocused()
      expect(await question.evaluate((element) => {
        const box = element.getBoundingClientRect()
        return [box.left >= 0, box.right <= innerWidth, box.top >= 0, box.bottom <= innerHeight, element.scrollWidth <= element.clientWidth]
      })).toEqual([true, true, true, true, true])
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[role="alertdialog"]'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/finish-${width}.png` })
      await page.keyboard.press('Escape')
      await expect(question).toHaveCount(0)

      await open()
      await question.locator('.panel__finish-now').click()
      const over = page.locator('.panel__game-over')
      await expect(over).toContainText(t.ended)
      await expect(over.locator('tbody tr').first()).toContainText('$1,990')
      // The first name of the winner stands in one line.
      expect(await over.locator('.panel__winner strong').evaluate((element) => {
        const text = element.firstChild!, range = document.createRange(), start = text.textContent!.indexOf('Aleksandra')
        range.setStart(text, start)
        range.setEnd(text, start + 'Aleksandra'.length)
        return range.getClientRects().length
      })).toBe(1)
      await expect(over.locator('tbody tr').nth(1)).toContainText('$150')
      await page.screenshot({ path: `test-results/finished-${width}.png` })

      // It is one of the finished games, and it can be saved: the notice about a failed save would show otherwise.
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('monopoly-finished-games')!).length)).toBe(1)
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.phase)).toBe('gameOver')
      await expect(page.locator('.save-failure')).toHaveCount(0)
    })
  })
}

test.describe('while computers play', () => {
  test.use({ reducedMotion: 'no-preference' })
  for (const paused of [false, true]) test(`a game with computers can be finished${paused ? ', also when they are paused' : ''}`, async ({ page }) => {
    await page.goto('/')
    await page.locator('.setup__add-player').click()
    for (const seat of [1, 2]) await page.locator('.setup__segmented').nth(seat).locator('label').last().click()
    await page.locator('.setup__start').click()
    await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
      save.game.current = 1
      save.game.phase = 'roll'
      localStorage.setItem('prepared', JSON.stringify(save))
    })
    await page.goto('icon.svg')
    await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
    await page.goto('/')
    await page.locator('.setup--saved .setup__start').click()
    await page.waitForTimeout(900)
    if (paused) await page.locator('.mobile-action-bar__pause').click()
    await page.locator('.header__settings-button').click()
    await page.locator('.header__finish').click()
    await page.locator('.panel__finish-now').click()
    await expect(page.locator('.panel__game-over')).toContainText(finishNowTexts.en.ended, { timeout: 4000 })
  })

  test('a game that ends behind the open question shows its result as a dialog', async ({ page }) => {
    await page.goto('/')
    await page.locator('.setup__segmented').nth(1).locator('label').last().click()
    await page.locator('.setup__start').click()
    await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
      // The turn of the computer is the last one.
      Object.assign(save.game, { current: 1, phase: 'endTurn', dice: [1, 2], roundLimit: 20, round: 20 })
      localStorage.setItem('prepared', JSON.stringify(save))
    })
    await page.goto('icon.svg')
    await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
    await page.goto('/')
    await expect(page.locator('.setup--saved .setup__start')).toBeVisible()
    // Inside the page, one tap after another: on a slow computer the game was over before the question was open.
    await page.evaluate(async () => {
      for (const selector of ['.setup--saved .setup__start', '.header__settings-button', '.header__finish']) {
        while (!document.querySelector(selector)) await new Promise((resolve) => { requestAnimationFrame(resolve) })
        document.querySelector<HTMLElement>(selector)!.click()
      }
    })
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await expect(page.locator('.panel__game-over')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.locator('.panel__game-over :focus, .panel__game-over:focus')).toHaveCount(1)
  })
})

test('the round can be played to its end first', async ({ page }) => {
  const t = finishNowTexts.pl
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
  await page.goto('/')
  await page.locator('.setup__start').click()
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, { current: 1, firstPlayer: 0, round: 8, phase: 'endTurn', dice: [1, 2], owners: { 39: 1 } })
    localStorage.setItem('prepared', JSON.stringify(save))
  })
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  const ask = async () => {
    await page.locator('.header__settings-button').click()
    await page.locator('.header__finish').click()
  }
  await ask()
  await expect(page.locator('.panel__finish-round')).toBeVisible()
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/finish-round.png' })
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[role="alertdialog"]'))).violations.map(({ id }) => id)).toEqual([])
  await page.locator('.panel__finish-round').click()
  await expect(page.locator('.game-notification')).toHaveText(t.agreed)
  await expect(page.locator('.phone-status__round')).toHaveText('Ostatnia runda')
  // It is agreed already.
  await ask()
  await expect(page.locator('.panel__finish-now')).toBeVisible()
  await expect(page.locator('.panel__finish-round')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  await page.locator('.mobile-action-bar__actions > button').first().click()
  await expect(page.locator('.panel__game-over')).toContainText(t.ended)
  await expect(page.locator('.save-failure')).toHaveCount(0)
})
