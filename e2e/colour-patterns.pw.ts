import { test, expect } from './fixtures'
import { colourPatternTexts } from '../src/i18n/colourPatterns'
import { CARDS } from '../src/game/cards'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const jailCard = (deck: 'chance' | 'communityChest') => CARDS[deck].findIndex(({ effect }) => effect.type === 'jailFree')
const JAIL_CARDS = { chance: jailCard('chance'), communityChest: jailCard('communityChest') }
const FIRST_OF_COLOUR = [1, 6, 11, 16, 21, 26, 31, 37]

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [844, 390, 16, 'en', 'dark'], [1280, 800, 16, 'es', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('streets of one colour share a pattern when the player wants it', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__start').click()
      await page.evaluate((streets) => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        // Every colour but the last one belongs to the first player, with houses on some.
        const colours = [[1, 3], [6, 8, 9], [11, 13, 14], [16, 18, 19], [21, 23, 24], [26, 27, 29], [31, 32, 34]].flat()
        Object.assign(save.game, { current: 0, phase: 'endTurn', dice: [1, 2], owners: Object.fromEntries([...colours.map((index) => [index, 0]), [37, 1]]), buildings: { 21: 2, 23: 2, 24: 2, 31: 1, 32: 1, 34: 1, 26: 'hotel', 27: 'hotel', 29: 'hotel' } })
        save.game.players[0].position = streets[4]
        localStorage.setItem('prepared', JSON.stringify(save))
      }, FIRST_OF_COLOUR)
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()

      const patterns = () => page.locator('.board > .space').evaluateAll((spaces, streets) => streets.map((index) => getComputedStyle(spaces[index].querySelector('.space__band')!).backgroundImage), FIRST_OF_COLOUR)
      expect((await patterns()).join()).not.toContain('svg')
      await page.locator('.header__settings-button').click()
      const setting = page.getByRole('checkbox', { name: colourPatternTexts[locale].setting })
      await setting.check()
      await expect(page.locator('#colour-patterns-hint')).toHaveText(colourPatternTexts[locale].hint)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.header__settings'))).violations.map(({ id }) => id)).toEqual([])
      await page.keyboard.press('Escape')
      // Eight colours, eight looks.
      expect(new Set(await patterns()).size).toBe(8)
      await page.screenshot({ path: `test-results/patterns-${width}-board.png` })

      // The name in the details stays readable on its colour.
      await page.locator('.board > .space').nth(21).locator('.space__details-trigger').click()
      expect(await page.locator('.space-dialog h2').evaluate((title) => getComputedStyle(title).backgroundImage)).toContain('svg')
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.space-dialog'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/patterns-${width}-details.png` })
      await page.keyboard.press('Escape')
      await page.locator('#mobile-tab-players').click()
      await page.waitForTimeout(200)
      await page.screenshot({ path: `test-results/patterns-${width}-players.png` })

      // It is a choice for this device, also for the next visit.
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-colour-patterns', '')
    })
  })
}

test.describe('the street that is for sale', () => {
  // The first street of the light blue ones.
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 4] } })
  for (const patterns of [false, true]) test(`keeps its colour among the others of its group${patterns ? ', with its pattern' : ''}`, async ({ game, page }) => {
    void game
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript((value) => localStorage.setItem('monopoly-colour-patterns', String(value)), patterns)
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('.mobile-action-bar__actions > button').first().click()
    const look = (sheet: string) => page.locator(`[data-game-sheet="${sheet}"] .group-progress li`).evaluateAll((cards) => cards.map((card) => {
      const style = getComputedStyle(card)
      return { strip: style.borderTopColor === 'rgba(0, 0, 0, 0)' ? style.backgroundColor : style.borderTopColor, pattern: style.backgroundImage.includes('svg') }
    }))
    const blue = { strip: 'rgb(143, 211, 244)', pattern: patterns }
    await expect(page.locator('[data-game-sheet="purchase"] .group-progress .is-this')).toHaveCount(1)
    expect(await look('purchase')).toEqual([blue, blue, blue])
    await page.screenshot({ path: `test-results/patterns-buy-${patterns}.png` })
    await page.waitForTimeout(600)
    await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click()
    await expect(page.locator('[data-game-sheet="auction"] .group-progress .is-this')).toHaveCount(1)
    expect(await look('auction')).toEqual([blue, blue, blue])
  })
})

test.describe('a trade with patterns', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })
  test('the streets have their pattern, the cards keep the colour of their deck', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => localStorage.setItem('monopoly-colour-patterns', 'true'))
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.evaluate((cards) => {
      const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
      Object.assign(save.game, { current: 0, phase: 'endTurn', dice: [1, 2], owners: { 6: 0, 8: 1, 9: 1 } })
      save.game.players[0].jailFreeCards = ['chance', 'communityChest']
      // A card in somebody's hand is not in its deck.
      for (const [deck, card] of Object.entries(cards)) for (const pile of Object.values(save.game.decks[deck])) if (Array.isArray(pile) && pile.includes(card)) pile.splice(pile.indexOf(card), 1)
      localStorage.setItem('prepared', JSON.stringify(save))
    }, JAIL_CARDS)
    await page.goto('icon.svg')
    await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
    await page.goto('/')
    await page.locator('.setup--saved .setup__start').click()
    await page.locator('.mobile-action-bar__trade').click()
    const chips = page.locator('[data-game-sheet="trade-create"] .trade-form__sides fieldset').first().locator('.trade-form__chip')
    await expect(chips).toHaveCount(3)
    for (const chip of await chips.all()) await chip.click()
    await page.locator('[data-game-sheet="trade-create"] button[type="submit"]').click()
    const offer = page.locator('[data-game-sheet="trade-confirmation"]')
    await offer.locator('.panel__trade-reveal').click()
    const looks = await offer.locator('.trade-assets__deed').evaluateAll((deeds) => deeds.map((deed) => {
      const style = getComputedStyle(deed)
      return { strip: style.borderLeftColor, pattern: style.backgroundImage.includes('svg') }
    }))
    expect(looks).toEqual([
      { strip: 'rgba(0, 0, 0, 0)', pattern: true },
      { strip: 'rgb(199, 83, 0)', pattern: false },
      { strip: 'rgb(26, 95, 180)', pattern: false },
    ])
    // This street completes the light blue ones: the line about it has the pattern too.
    expect(await offer.locator('.trade-outcome > li').evaluate((line) => getComputedStyle(line).backgroundImage)).toContain('svg')
    await page.screenshot({ path: 'test-results/patterns-trade.png' })
  })
})
