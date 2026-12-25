import { test, expect } from './fixtures'
import { logFilterTexts } from '../src/i18n/logFilter'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const KEY = 'monopoly.game.save'
const names = ['Aleksandra', 'Maksymilian', 'Bartholomew', 'Esperanza']

for (const [viewport, textSize] of [[{ width: 280, height: 653 }, 16], [{ width: 280, height: 653 }, 24], [{ width: 390, height: 740 }, 16], [{ width: 844, height: 390 }, 16], [{ width: 1280, height: 800 }, 16]] as const) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${textSize} ${locale}`, () => {
      const phone = viewport.width < 1100
      test.use({ viewport, hasTouch: phone, isMobile: phone, e2eConfig: { dice: [1, 3] } })

      test('the log shows the events of one player', async ({ game, page }) => {
        void game
        const t = logFilterTexts[locale]
        if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        for (let count = 2; count < 4; count++) await page.locator('.setup__add-player').click()
        for (const [seat, name] of names.entries()) await page.locator('.setup__player-name').nth(seat).fill(name)
        await page.locator('.setup__start').click()
        await expect(page.locator('.board')).toBeVisible()
        const save = await page.evaluate((key) => {
          const stored = JSON.parse(localStorage.getItem(key)!)
          const events = stored.game.events
          const add = (event: object) => events.push({ id: events.length + 1, turn: 1 + Math.floor(events.length / 3), ...event })
          for (let turn = 0; turn < 12; turn++) {
            const seat = turn % 4
            add({ actorId: seat, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' })
            if (seat === 1) add({ actorId: 1, type: 'rentPaid', propertyIndex: 5, debtorId: 1, creditorId: 0, amount: 25, paid: 25, unpaid: 0 })
            add({ actorId: seat, type: 'turnEnded', nextPlayerId: (seat + 1) % 4, phase: 'roll' })
          }
          return JSON.stringify(stored)
        }, KEY)
        await page.goto('about:blank')
        await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [KEY, save])
        await page.goto('/')
        await page.locator('.setup--saved .setup__start').click()
        await (phone ? page.locator('#mobile-tab-log') : page.locator('[role="tab"][aria-controls="mobile-log-panel"]').first()).click()

        const entries = page.locator('.game-log__entry')
        const filter = page.getByRole('group', { name: t.label })
        await expect(entries).toHaveCount(28)
        await expect(filter.getByRole('button', { name: t.everyone })).toHaveAttribute('aria-pressed', 'true')
        for (const button of await filter.getByRole('button').all()) {
          const box = (await button.boundingBox())!
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
          expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
          expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        }
        // Three rolls of her own and the three rents she was paid.
        await filter.getByRole('button', { name: 'Aleksandra' }).click()
        await expect(entries).toHaveCount(6)
        await expect(page.locator('.game-log__header span')).toContainText('6')
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.game-log'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/log-by-player-${viewport.width}-${textSize}-${locale}.png` })
        await filter.getByRole('button', { name: 'Esperanza' }).click()
        await expect(entries).toHaveCount(3)
        await filter.getByRole('button', { name: t.everyone }).click()
        await expect(entries).toHaveCount(28)
      })
    })
  }
}
