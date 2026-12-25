import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { haggleTexts } from '../src/i18n/haggle'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
const SAVE = 'monopoly.game.save'
/** On top of everything else, not only inside the window. */
const seen = (element: Element) => {
  const box = element.getBoundingClientRect()
  return [box.top + 2, box.bottom - 2].every((y) => element.contains(document.elementFromPoint(box.left + box.width / 2, y)))
}
const read = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).game, SAVE)

for (const [width, height, textSize, locale, scheme, people] of [[390, 740, 16, 'pl', 'light', 1], [280, 653, 24, 'es', 'dark', 2], [320, 568, 16, 'es', 'light', 1], [844, 390, 16, 'pl', 'dark', 2], [568, 320, 16, 'es', 'light', 1], [1280, 800, 16, 'en', 'light', 1]] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    const t = haggleTexts[locale]
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme, e2eConfig: { dice: [4, 6, 4, 6] } })

    test('a person asks a computer for more', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      // With a second person the phone is handed over first.
      if (people === 2) await page.locator('.setup__add-player').click()
      await page.locator('input[name="player-controller-1"][value="computer"]').evaluate((input: HTMLInputElement) => input.click())
      await page.locator('.setup__player-name').nth(1).fill('Konstanty Aleksander')
      await page.locator('.setup__start').click()
      // The computer needs one orange street, which the person has.
      const prepared = await page.evaluate((key) => {
        const envelope = JSON.parse(localStorage.getItem(key)!)
        const last = envelope.game.events.at(-1)
        Object.assign(envelope.game, {
          owners: { 16: 1, 18: 1, 19: 0 }, current: 1, phase: 'endTurn',
          players: envelope.game.players.map((player: { id: number }) => player.id === 1 ? { ...player, cash: 3000 } : player),
          computerTradeTracking: { turnPlayerId: 1, proposalsThisTurn: 0, rejectedOffers: [] },
          events: [...envelope.game.events, { id: last.id + 1, turn: last.turn, actorId: 0, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' }],
        })
        return JSON.stringify(envelope)
      }, SAVE)
      const open = async () => {
        await page.goto('icon.svg')
        await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SAVE, prepared])
        await page.goto('/')
        await page.locator('.setup--saved .setup__start').click()
        if (people === 2) await page.locator('.panel__trade-reveal').click()
      }
      await open()
      const sheet = page.locator('[data-game-sheet="trade-confirmation"]')
      const ask = sheet.locator('.haggle button')
      await expect(ask).toHaveCount(3)
      await expect(sheet.locator('.haggle p')).toHaveText(t.ask)
      const offered = (await read(page)).trade.offer.cash
      expect(await sheet.locator('.trade-assets__cash').evaluate((sum) => sum.scrollWidth <= sum.clientWidth && sum.clientHeight < parseFloat(getComputedStyle(sum).fontSize) * 2), 'the sum in one line').toBe(true)
      expect(await sheet.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      await expect(sheet.locator('.panel__trade-actions button').first()).toBeInViewport({ ratio: 1 })
      expect(await ask.evaluateAll((buttons) => buttons.map((button) => button.scrollWidth <= button.clientWidth))).toEqual([true, true, true])
      if (textSize === 16) expect(await ask.evaluateAll((buttons, source) => buttons.map(new Function(`return ${source}`)()), seen.toString()), 'seen without scrolling').toEqual([true, true, true])
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('[data-game-sheet="trade-confirmation"]'))).violations.map(({ id }) => id)).toEqual([])
      await page.screenshot({ path: `test-results/haggle-${width}.png` })

      // A modest wish is granted at once.
      await ask.first().click()
      await expect(sheet).toHaveCount(0)
      const made = await read(page)
      expect(made.owners[19]).toBe(1)
      expect(made.players[0].cash).toBe(1500 + offered + 20)

      // Too much: the computer has only a little to spare.
      const poor = await page.evaluate((value) => {
        const envelope = JSON.parse(value)
        envelope.game.players[1].cash = 1500
        return JSON.stringify(envelope)
      }, prepared)
      await page.goto('icon.svg')
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SAVE, poor])
      await page.goto('/')
      await page.locator('.setup--saved .setup__start').click()
      if (people === 2) await page.locator('.panel__trade-reveal').click()
      await ask.last().click()
      await expect(ask).toHaveCount(0)
      await expect(sheet.locator('.haggle__answer')).toContainText('Konstanty Aleksander')
      await expect.poll(() => sheet.locator('.haggle__answer').evaluate(seen)).toBe(true)
      await expect(sheet.locator('.panel__trade-actions button').first()).toBeFocused()
      await page.screenshot({ path: `test-results/haggle-last-${width}.png` })
      const last = await read(page)
      expect(last.trade.answer).toBe('lastWord')
      await sheet.locator('.panel__trade-actions button').first().click()
      await expect(sheet).toHaveCount(0)
      expect((await read(page)).players[0].cash).toBe(1500 + last.trade.offer.cash)
    })
  })
}
