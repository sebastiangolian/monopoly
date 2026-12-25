import { test, expect } from './fixtures'
import { otherGamesTexts } from '../src/i18n/otherGames'
import en from '../src/i18n/en'
import es from '../src/i18n/es'
import pl from '../src/i18n/pl'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const dictionaries = { en, es, pl }
const act = '.mobile-action-bar__actions > button'

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [844, 390, 16, 'pl', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = otherGamesTexts[locale]
    const words = dictionaries[locale].game
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [1, 3] } })

    test('one game waits while another is played', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      const start = async (first: string) => {
        await page.locator('.setup__player-name').first().fill(first)
        await page.locator('.setup__start').click()
        await expect(page.locator('.board')).toBeVisible()
      }
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      await page.goto('/')
      await start('Aleksandra Konstancja')
      await page.locator(act).first().click()
      await expect(page.locator('.player-hud__cash').first()).toHaveText('$1,300')

      // Settings, New game, "Keep it for later": the form for the next game.
      await page.locator('.header__settings-button').click()
      await page.locator('.header__restart').click()
      const question = page.getByRole('alertdialog')
      await expect(question).toBeInViewport({ ratio: 1 })
      await question.getByRole('button', { name: words.keepGame }).click()
      await start('Zosia')
      await expect(page.locator('.player-hud__cash').first()).toHaveText('$1,500')

      await page.reload()
      await expect(page.locator('.saved-game')).toContainText('Zosia')
      const waiting = page.locator('.other-games li')
      await expect(waiting).toHaveCount(1)
      await expect(waiting).toContainText('Aleksandra Konstancj')
      expect(await fits()).toBe(0)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.setup'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/other-games-${width}.png`, fullPage: true })

      // Back to the first game, exactly as it was; now the second one waits.
      await waiting.getByRole('button', { name: new RegExp(`^${t.play}`) }).click()
      await expect(page.locator('.player-hud__cash').first()).toHaveText('$1,300')
      await page.reload()
      await expect(page.locator('.saved-game')).toContainText('Aleksandra')
      await expect(waiting).toHaveCount(1)
      await expect(waiting).toContainText('Zosia')

      // It is also in the list of games of the new game screen, where it can be deleted.
      await page.locator('.setup--saved > button').nth(1).click()
      await page.locator('.finished-games__open').click()
      const list = page.locator('.finished-games')
      await expect(list.locator('.other-games li')).toHaveCount(1)
      expect((await page.evaluate(() => document.querySelectorAll('.finished-games')[0].scrollWidth - document.querySelectorAll('.finished-games')[0].clientWidth))).toBe(0)
      const remove = list.locator('.other-games__remove')
      await remove.click()
      await expect(remove).toHaveText(t.confirmRemove)
      await page.waitForTimeout(550)
      await remove.click()
      await expect(list.locator('.other-games')).toHaveCount(0)
    })
  })
}

test.describe('no room in the browser', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })
  test('says so before the saved game is lost', async ({ page }) => {
    await page.addInitScript(() => {
      const store = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'monopoly-other-games') throw new DOMException('full', 'QuotaExceededError')
        store.call(this, key, value)
      }
    })
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.reload()
    await page.locator('.setup--saved > button').nth(1).click()
    await page.locator('.setup__start').click()
    await expect(page.locator('.setup [role="alert"]')).toHaveText(otherGamesTexts.en.noRoom)
    await expect(page.locator('.board')).toHaveCount(0)
    await page.locator('.setup__start').click()
    await expect(page.locator('.board')).toBeVisible()
  })
})

test.describe('the end of a game', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], playerCash: [10, 900] } })
  test('leads back to the game that waits', async ({ page, game }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__player-name').first().fill('Waiting')
    await page.locator('.setup__start').click()
    await page.reload()
    await page.locator('.setup--saved > button').nth(1).click()
    await page.locator('.setup__player-name').first().fill('Short')
    await page.locator('.setup__start').click()
    await page.locator(act).first().click()
    await page.locator('[data-game-sheet="debt"] button').last().click()
    await page.getByRole('alertdialog').getByRole('button').first().click()
    await page.locator('.panel__new-game').click()
    await page.locator('.setup__saved-note button').click()
    await expect(page.locator('.saved-game')).toContainText('Waiting')
    await page.locator('.setup--saved .setup__start').click()
    await expect(page.locator('.player-hud')).toContainText('Waiting')
    // It is played again, so it does not wait any more.
    expect(await page.evaluate(() => localStorage.getItem('monopoly-other-games'))).toBe('[]')
  })
})
