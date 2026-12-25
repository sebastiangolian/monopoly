import { test, expect } from './fixtures'
import { getUi } from '../src/i18n/ui'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const KEY = 'monopoly.game.save'
const names = ['Aleksandra', 'Maksymilian', 'Bartholomew', 'Esperanza']

for (const [width, height, textSize, players, locale] of [
  [1024, 768, 16, 4, 'pl'], [1100, 700, 24, 3, 'es'], [1280, 720, 16, 4, 'en'], [1280, 800, 16, 2, 'pl'], [1440, 900, 16, 3, 'es'], [1920, 1080, 16, 4, 'pl'],
  [1100, 640, 24, 4, 'en'], [844, 390, 16, 2, 'en'], [390, 740, 16, 2, 'en'], [820, 1180, 16, 2, 'en'],
] as const) {
  const roomy = width > height && height >= 600 && !(textSize > 16 && height < 660)
  for (const colorScheme of roomy ? ['light', 'dark'] as const : ['light'] as const) {
    test.describe(`${width}x${height} ${textSize} ${locale} ${colorScheme}`, () => {
      test.use({ viewport: { width, height }, colorScheme, e2eConfig: { dice: [1, 3] } })

      test(roomy ? 'the latest events stand under the players, none of them cut' : 'the board needs the room of the latest events', async ({ game, page }) => {
        void game
        if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        for (let count = 2; count < players; count++) await page.locator('.setup__add-player').click()
        for (let seat = 0; seat < players; seat++) await page.locator('.setup__player-name').nth(seat).fill(names[seat])
        await page.locator('.setup__start').click()
        await expect(page.locator('.board')).toBeVisible()
        const save = await page.evaluate(([key, count]) => {
          const stored = JSON.parse(localStorage.getItem(key as string)!)
          const events = stored.game.events
          const add = (event: object) => events.push({ id: events.length + 1, turn: 1, ...event })
          for (let turn = 0; turn < 24; turn++) {
            const actorId = turn % (count as number)
            add({ actorId, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' })
            if (turn % 3 === 0) add({ actorId, type: 'cardDrawn', deck: 'chance', cardId: turn % 10 })
            else if (turn % 3 === 1) add({ actorId, type: 'rentPaid', propertyIndex: 32, debtorId: actorId, creditorId: (actorId + 1) % (count as number), amount: 1275, paid: 1275, unpaid: 0 })
            else add({ actorId, type: 'propertyPurchased', propertyIndex: 5, price: 200 })
          }
          return JSON.stringify(stored)
        }, [KEY, players] as const)
        await page.goto('about:blank')
        await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [KEY, save])
        await page.goto('/')
        await page.locator('.setup--saved .setup__start').click()
        await expect(page.locator('.board')).toBeVisible()
        const section = page.locator('.recent-events')
        if (!roomy) return expect(section.getByRole('heading')).toBeHidden()

        await expect(section.getByRole('heading')).toHaveText(getUi(locale).panel.recentEvents)
        await expect(section.locator('li').first()).toContainText('Reading Railroad')
        const measured = await page.evaluate(() => {
          const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          const list = rect('.recent-events ol')
          const items = Array.from(document.querySelectorAll('.recent-events li')).map((item) => item.getBoundingClientRect())
          const shown = items.filter((item) => item.left < list.right - 1)
          return {
            shown: shown.length,
            cut: shown.filter((item) => item.bottom > list.bottom + 1 || item.top < list.top - 1).length,
            belowCards: list.top >= rect('.player-hud__card:last-child').bottom,
            aboveActions: list.bottom <= rect('.mobile-action-bar').top + 1,
            settingsBesideFirstCard: Math.abs(rect('.header__settings-button').top - rect('.player-hud__card').top) <= 8 && rect('.header__settings-button').left >= rect('.player-hud__card').right - 1,
            pageScrolls: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
          }
        })
        await page.screenshot({ path: `test-results/recent-events-${width}-${colorScheme}.png` })
        expect(measured).toEqual({ shown: expect.any(Number), cut: 0, belowCards: true, aboveActions: true, settingsBesideFirstCard: true, pageScrolls: false })
        expect(measured.shown).toBeGreaterThanOrEqual(textSize > 16 ? 1 : 3)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.recent-events'))
        expect(audit.violations.map(({ id }) => id)).toEqual([])

        // Another tab needs the column.
        await page.locator('#mobile-tab-log').click()
        await expect(section).toBeHidden()
      })
    })
  }
}
