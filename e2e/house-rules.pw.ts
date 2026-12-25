import { test, expect } from './fixtures'
import { HOUSE_RULES } from '../src/game/houseRules'
import { houseRuleTexts } from '../src/i18n/houseRules'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const act = '.mobile-action-bar__actions > button'

for (const [width, height, textSize, locale] of [[390, 740, 16, 'pl'], [280, 653, 24, 'es'], [360, 640, 16, 'en'], [844, 390, 16, 'pl'], [820, 1180, 16, 'es'], [1280, 800, 16, 'en']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = houseRuleTexts[locale]
    // Ann pays Income Tax, Bob lands on Free Parking, then Ann on Connecticut Avenue.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, e2eConfig: { dice: [1, 3, 3, 4, 2, 3], playerPositions: [0, 13] } })

    test('a pot waits on Free Parking and a space nobody buys stays with the bank', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      const rules = page.locator('.setup__house-rules')
      await expect(rules.locator('summary')).toContainText(t.none)
      await rules.locator('summary').click()
      for (const rule of ['parkingPot', 'noAuctions'] as const) await rules.getByRole('checkbox', { name: t.rules[rule].title }).check()
      await expect(rules.locator('summary')).toContainText(`${t.rules.parkingPot.title}, ${t.rules.noAuctions.title}`)
      const boxes = await rules.locator('label').evaluateAll((labels) => labels.map((label) => {
        const [box, text] = [label.querySelector('input')!.getBoundingClientRect(), label.querySelector('span')!.getBoundingClientRect()]
        return text.left >= box.right && text.right <= innerWidth && Math.abs(text.top - box.top) < 12
      }))
      expect(boxes, 'the text stands beside its box, for the rules and the two names of the head start').toEqual([...HOUSE_RULES, 'Ann', 'Bob'].map(() => true))
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.setup'))).violations.map(({ id }) => id)).toEqual([])
      await page.locator('.setup__start').click()

      await page.locator(act).first().click()
      const parking = page.locator('.board > .space').nth(20)
      await expect(parking).toContainText('$200')
      const amount = await parking.locator('.space__note').evaluate((note) => {
        const [text, space] = [note.getBoundingClientRect(), note.closest('.space')!.getBoundingClientRect()]
        return { inside: text.top >= space.top && text.bottom <= space.bottom + 0.5 && text.left >= space.left && text.right <= space.right, height: text.height > 5 }
      })
      expect(amount).toEqual({ inside: true, height: true })
      await page.locator(act).first().click()
      await page.locator(act).first().click()
      await expect(page.locator('.player-hud__cash').nth(1)).toHaveText('$1,700')
      await expect(page.locator('.game-log__entries')).toContainText(t.fromPot.trim())
      await expect(parking).not.toContainText('$')

      await page.locator(act).first().click()
      await page.locator(act).first().click()
      const sheet = page.locator('[data-game-sheet="purchase"]')
      await expect(sheet).toContainText(t.passHint)
      await sheet.getByRole('button', { name: t.pass }).click()
      await expect(sheet).toHaveCount(0)
      await expect(page.locator('[data-game-sheet="auction"]')).toHaveCount(0)
      await expect(page.locator(act).first()).toBeEnabled()

      // The rules are in the help of this game, and the next one starts with the same choice.
      await page.locator('.header__settings-button').click()
      await page.locator('.how-to-play__open').click()
      await expect(page.locator('.how-to-play__house-rules')).toContainText(t.rules.noAuctions.text)
      await expect(page.locator('.how-to-play__topics')).toContainText(t.buying)
      await page.reload()
      await expect(page.locator('.saved-game__house-rules')).toContainText(t.rules.parkingPot.title)
      await page.locator('.setup--saved button').last().click()
      await expect(page.locator('.setup__house-rules summary')).toContainText(t.rules.noAuctions.title)
    })
  })
}

test.describe('the pot while a piece moves', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })
  test('grows when the piece has arrived, not before', async ({ game, page }) => {
    void game
    await page.goto('/')
    await page.locator('.setup__house-rules summary').click()
    await page.locator('input[value="parkingPot"]').check()
    await page.locator('.setup__start').click()
    await page.locator(act).first().click()
    await expect(page.locator('.token--moving')).toHaveCount(1)
    const parking = page.locator('.board > .space').nth(20)
    expect(await parking.textContent()).not.toContain('$')
    await expect(page.locator('.token--moving')).toHaveCount(0)
    await expect(parking).toContainText('$200')
  })
})

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 24, 'es', 'dark'], [320, 568, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`the first lap and Jail ${width}x${height} ${textSize} ${locale}`, () => {
    const t = houseRuleTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [1, 2, 1, 2] } })
    test('no purchase before GO and no rent for a player in Jail', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__house-rules summary').click()
      for (const rule of ['firstLap', 'noRentInJail']) await page.locator(`input[value=${rule}]`).check()
      await page.locator('.setup__start').click()
      await page.locator(act).first().click()
      const words = (text: string) => new RegExp(text.replace(/\{\w+\}/g, '.+').replace(/[?()]/g, '\\$&') + '$')
      await expect(page.locator('.game-notification')).toHaveText(words(t.notYet))
      await expect(page.locator('[data-game-sheet="purchase"]')).toHaveCount(0)
      await page.screenshot({ path: `test-results/first-lap-${width}.png` })

      // The same roll takes the other player to a space of the first one, who is in Jail.
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        Object.assign(save.game, { current: 1, phase: 'roll', dice: null, owners: { 3: 0 } })
        Object.assign(save.game.players[0], { inJail: true, position: 10 })
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      await page.waitForTimeout(600)
      await page.locator(act).first().click()
      await expect(page.locator('.game-notification')).toHaveText(words(t.rentWaived))
      await expect(page.locator('.player-hud__cash').nth(1)).toHaveText('$1,500')
      await expect(page.locator('.phone-space-card__detail')).toContainText(t.noRent)
      expect(await page.locator('.phone-space-card').evaluate((card) => [card.scrollWidth <= card.clientWidth, card.scrollHeight <= card.clientHeight + 1])).toEqual([true, true])
      await page.locator('.game-notification').click()
      await page.screenshot({ path: `test-results/rent-in-jail-${width}.png` })
      await expect(page.locator('.save-failure')).toHaveCount(0)
    })
  })
}

for (const [width, height, locale] of [[360, 560, 'pl'], [360, 560, 'en'], [360, 560, 'es'], [320, 568, 'pl']] as const) {
  test.describe(`a full table ${width}x${height} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 2] } })
    test('the card says in whole words that no rent is due', async ({ game, page }) => {
      void game
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').click()
      await page.locator('.setup__player-name').nth(2).fill('Aleksandra Konstancja')
      await page.locator('.setup__start').click()
      // The other three have played since: one line of news for each of them.
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
        const { events } = save.game
        const add = (event: object) => events.push({ id: events.length + 1, turn: events.at(-1).turn, ...event })
        for (const id of [0, 1, 2, 3]) {
          add({ type: 'propertyPurchased', actorId: id, propertyIndex: [6, 8, 9, 11][id], price: 100 })
          add({ type: 'turnEnded', actorId: id, nextPlayerId: (id + 1) % 4, phase: 'roll' })
        }
        Object.assign(save.game, { current: 0, phase: 'roll', dice: null, houseRules: ['noRentInJail'], timeLimit: 60, owners: { 3: 2, 6: 0, 8: 1, 9: 2, 11: 3 } })
        Object.assign(save.game.players[2], { inJail: true, position: 10 })
        Object.assign(save.game.players[0], { position: 3 })
        localStorage.setItem('prepared', JSON.stringify(save))
      })
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      await expect(page.locator('.phone-status__recap li')).toHaveCount(3)
      const card = page.locator('.phone-space-card')
      await expect(card).toContainText(houseRuleTexts[locale].noRent)
      await page.screenshot({ path: `test-results/full-table-${width}-${locale}.png` })
      const cut = await card.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(element.querySelector('.phone-space-card__detail > span:last-child')!)
        return [...range.getClientRects()].filter((line) => line.bottom > box.bottom || line.right > box.right).length
      })
      expect(cut).toBe(0)
      // Enough of the name to know whose space it is, and the reason in the details.
      expect(await card.locator('.phone-space-card__owner').evaluate((owner) => owner.clientWidth / parseFloat(getComputedStyle(owner).fontSize))).toBeGreaterThan(5)
      await page.locator('.board > .space').nth(3).locator('.space__details-trigger').click()
      await expect(page.locator('.space-dialog__facts')).toContainText(houseRuleTexts[locale].ownerInJail)
    })
  })
}
