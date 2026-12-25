import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { otherGamesTexts } from '../src/i18n/otherGames'
import en from '../src/i18n/en'
import es from '../src/i18n/es'
import pl from '../src/i18n/pl'
import { getUi } from '../src/i18n/ui'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const dictionaries = { en, es, pl }
const act = '.mobile-action-bar__actions > button'

async function start(page: Page, first: string) {
  await page.locator('.setup__player-name').first().fill(first)
  await page.locator('form.setup .setup__start').click()
  await expect(page.locator('.board')).toBeVisible()
}
async function leave(page: Page, answer: string) {
  await page.locator('.header__settings-button').click()
  await page.locator('.header__restart').click()
  await page.getByRole('alertdialog').getByRole('button', { name: answer }).click()
}
/** First names of the current game and of the waiting ones, as stored. */
const stored = (page: Page) => page.evaluate(() => {
  const first = (save: { game: { players: { name: string }[] } } | null) => save?.game.players[0].name ?? null
  return {
    current: first(JSON.parse(localStorage.getItem('monopoly.game.save') ?? 'null')),
    waiting: JSON.parse(localStorage.getItem('monopoly-other-games') ?? '[]').map((entry: { save: Parameters<typeof first>[0] }) => first(entry.save)),
  }
})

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
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      await page.goto('/')
      await start(page, 'Aleksandra Konstancja')
      await page.locator(act).first().click()
      await expect(page.locator('.player-hud__cash').first()).toHaveText('$1,300')

      // Settings, New game, "Keep it for later": the form for the next game.
      await page.locator('.header__settings-button').click()
      await page.locator('.header__restart').click()
      const question = page.getByRole('alertdialog')
      await expect(question).toBeInViewport({ ratio: 1 })
      await question.getByRole('button', { name: words.keepGame }).click()
      await start(page, 'Zosia')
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
    await expect(page.locator('.setup [role="alert"]')).toBeInViewport({ ratio: 1 })
    // The second half of a double tap is not an answer.
    await page.locator('.setup__start').click()
    await expect(page.locator('.board')).toHaveCount(0)
    await page.waitForTimeout(750)
    await page.locator('.setup__start').click()
    await expect(page.locator('.board')).toBeVisible()
  })
})

test('a game that cannot be saved is not left for later', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await page.goto('/')
  await start(page, 'Only here')
  await page.locator('.save-failure button').last().click()
  await expect(page.locator('.save-failure')).toHaveCount(0)
  await leave(page, en.game.keepGame)
  await expect(page.locator('.save-failure')).toBeVisible()
  await expect(page.locator('.player-hud')).toContainText('Only here')
})

test.describe('five waiting games', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await start(page, 'G1')
    for (let index = 2; index <= 6; index++) {
      await leave(page, en.game.keepGame)
      await start(page, `G${index}`)
    }
    expect(await stored(page)).toEqual({ current: 'G6', waiting: ['G5', 'G4', 'G3', 'G2', 'G1'] })
    await page.reload()
  })

  test('swap with the saved one without losing any', async ({ page }) => {
    await page.locator('.other-games li').filter({ hasText: 'G3' }).getByRole('button', { name: /^Play on/ }).click()
    await expect(page.locator('.player-hud')).toContainText('G3')
    expect(await stored(page)).toEqual({ current: 'G3', waiting: ['G6', 'G5', 'G4', 'G2', 'G1'] })
  })

  test('are not dropped for a sixth before a second tap', async ({ page }) => {
    await page.locator('.setup--saved > button').nth(1).click()
    await page.locator('.setup__player-name').first().fill('G7')
    await page.locator('form.setup .setup__start').click()
    await expect(page.locator('.setup [role="alert"]')).toContainText('5 games are waiting already. Tap again to delete the oldest one: G1')
    await expect(page.locator('.setup [role="alert"]')).toBeInViewport({ ratio: 1 })
    expect(await stored(page)).toEqual({ current: 'G6', waiting: ['G5', 'G4', 'G3', 'G2', 'G1'] })
    await page.waitForTimeout(750)
    await page.locator('form.setup .setup__start').click()
    await expect(page.locator('.player-hud')).toContainText('G7')
    expect(await stored(page)).toEqual({ current: 'G7', waiting: ['G6', 'G5', 'G4', 'G3', 'G2'] })
  })

  test('are deleted one by one with the keyboard', async ({ page }) => {
    const remove = page.locator('.other-games li').filter({ hasText: 'G4' }).locator('.other-games__remove')
    await remove.focus()
    const before = await page.locator('.other-games li').filter({ hasText: 'G4' }).getByRole('button', { name: /^Play on/ }).boundingBox()
    await page.keyboard.press('Enter')
    await expect(remove).toHaveText(otherGamesTexts.en.confirmRemove)
    const asking = await page.locator('.other-games li').filter({ hasText: 'G4' }).getByRole('button', { name: /^Play on/ }).boundingBox()
    expect([asking!.x, asking!.width]).toEqual([before!.x, before!.width])
    await page.waitForTimeout(550)
    await page.keyboard.press('Enter')
    await expect(page.locator('.other-games li')).toHaveCount(4)
    await expect(page.locator('.other-games li').filter({ hasText: 'G3' }).getByRole('button', { name: /^Play on/ })).toBeFocused()
  })
})

test.describe('two windows', () => {
  test('show the same waiting games', async ({ page, context }) => {
    await page.goto('/')
    await start(page, 'First')
    await leave(page, en.game.keepGame)
    await start(page, 'Second')
    const other = await context.newPage()
    await other.goto('/')
    await expect(other.locator('.other-games li')).toContainText('First')
    // The question about "Second" is over once the other window has opened "First".
    await page.locator('.header__settings-button').click()
    await page.locator('.header__restart').click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await other.locator('.other-games li').getByRole('button', { name: /^Play on/ }).click()
    await expect(page.locator('.player-hud')).toContainText('First')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect(await stored(page)).toEqual({ current: 'First', waiting: ['Second'] })
  })

  test('do not bring a deleted game back', async ({ page, context }) => {
    await page.goto('/')
    await start(page, 'Deleted')
    const other = await context.newPage()
    await other.goto('/')
    await expect(other.locator('.saved-game')).toContainText('Deleted')
    await leave(page, en.game.confirmRestart)
    await expect(other.locator('.saved-game')).toHaveCount(0)
    await start(other, 'New')
    expect(await stored(other)).toEqual({ current: 'New', waiting: [] })
  })

  test('do not let the computers of one write over a game opened in the other', async ({ page, context }) => {
    await page.clock.install()
    await page.addInitScript(() => window.addEventListener('storage', (event) => { if (document.documentElement.dataset.deaf) event.stopImmediatePropagation() }))
    await page.goto('/')
    await start(page, 'Opened')
    await leave(page, en.game.keepGame)
    await page.locator('.setup__segmented').first().locator('label').last().click()
    // The first computer is about to move, and moves before the news from the other window has arrived.
    await page.clock.pauseAt(Date.now() + 60_000)
    await start(page, 'Computer')
    await page.evaluate(() => { document.documentElement.dataset.deaf = 'yes' })
    const other = await context.newPage()
    await other.goto('/')
    await other.locator('.other-games li').getByRole('button', { name: /^Play on/ }).click()
    await expect(other.locator('.player-hud')).toContainText('Opened')
    await page.clock.runFor(20_000)
    await expect(page.locator('.player-hud')).toContainText('Opened')
    expect(await stored(other)).toEqual({ current: 'Opened', waiting: ['Computer'] })
  })
})

for (const [width, height, textSize, locale] of [[280, 653, 24, 'es'], [320, 568, 16, 'pl'], [844, 390, 16, 'pl'], [1280, 800, 16, 'en']] as const) {
  test(`what stops a new game is seen ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
    await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
    await page.goto('/')
    for (const toggle of await page.locator('.setup__segmented').all()) await toggle.locator('label').last().click()
    await page.locator('form.setup .setup__start').click()
    const alert = page.locator('form.setup [role="alert"]')
    await expect(alert).toHaveText(getUi(locale).requireHumanPlayer)
    // On top of everything else, not only inside the window.
    expect(await alert.evaluate((element) => {
      const box = element.getBoundingClientRect()
      return [box.top + 2, box.bottom - 2].map((y) => document.elementFromPoint(box.left + box.width / 2, y) === element)
    })).toEqual([true, true])
    await page.screenshot({ path: `test-results/setup-alert-${width}.png` })
  })
}
