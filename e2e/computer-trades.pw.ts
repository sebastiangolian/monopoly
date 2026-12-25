import { test, expect } from './fixtures'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const SAVE = 'monopoly.game.save'
/** What the person reads: the swap in words, and what it gave Leo. */
const words = {
  en: { settled: /^Trade: Leo gives .*Marvin Gardens; Mia gives .*Illinois Avenue\.$/, recap: 'Red: whole colour' },
  pl: { settled: /^Wymiana: Leo oddaje .*Marvin Gardens, Mia oddaje .*Illinois Avenue\.$/, recap: 'Czerwone: cały kolor' },
  es: { settled: /^Intercambio: Leo entrega .*Marvin Gardens; Mia entrega .*Illinois Avenue\.$/, recap: 'Rojo: color completo' },
} as const

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [4, 6, 4, 6, 4, 6] } })

      test('two computers swap streets, and the person sees what changed hands', async ({ game, page }) => {
        void game
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__add-player').tap()
        for (const seat of [1, 2]) await page.locator(`input[name="player-controller-${seat}"][value="computer"]`).evaluate((input: HTMLInputElement) => input.click())
        await page.locator('.setup__start').tap()
        await expect(page.locator('.board')).toBeVisible()

        // Leo is one red street short, Mia one yellow street, and each has what the other needs.
        const save = await page.evaluate((key) => {
          const envelope = JSON.parse(localStorage.getItem(key)!)
          const last = envelope.game.events.at(-1)
          Object.assign(envelope.game, {
            owners: { 21: 1, 23: 1, 24: 2, 26: 2, 27: 2, 29: 1 }, current: 1, phase: 'endTurn',
            players: envelope.game.players.map((player: { id: number }) => ({ ...player, cash: 700 })),
            computerTradeTracking: { turnPlayerId: 1, proposalsThisTurn: 0, rejectedOffers: [] },
            events: [...envelope.game.events, { id: last.id + 1, turn: last.turn, actorId: 0, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' }],
          })
          return JSON.stringify(envelope)
        }, SAVE)
        await page.addInitScript(([key, value]) => {
          if (sessionStorage.getItem('prepared')) return
          sessionStorage.setItem('prepared', '1')
          localStorage.setItem(key, value)
        }, [SAVE, save])
        await page.reload()
        await page.locator('.setup--saved .setup__start').tap()

        const offer = page.locator('.panel__trade-handover')
        await expect(offer).toBeVisible()
        await expect(offer.locator('#trade-handover-instructions'), 'nothing to review').toHaveCount(0)
        await expect(page.locator('.phone-status__event')).toHaveText(words[locale].settled, { timeout: 10_000 })

        const recap = page.locator('.phone-status__recap > li').first()
        await expect(recap).toContainText(words[locale].recap, { timeout: 15_000 })
        // Mia has the yellow streets now, then comes what she did in her own turn.
        const rows = page.locator('.phone-status__recap > li')
        await expect(rows).toHaveCount(3)
        const table = await page.evaluate(() => {
          const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          const [status, recap, roll] = ['.phone-status', '.phone-status__recap', '.phone-status__roll'].map(box)
          return { inside: recap.bottom <= status.bottom + 1 && recap.right <= status.right + 1, clear: recap.top >= roll.bottom - 1 }
        })
        expect(table, 'the lines have room on the table').toEqual({ inside: true, clear: true })
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.phone-status'))).violations.map(({ id }) => id)).toEqual([])
        await page.waitForTimeout(1500)
        await page.screenshot({ path: `test-results/computer-trades-${viewport.width}-${locale}.png` })
        const owners = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).game.owners, SAVE)
        expect(owners).toMatchObject({ 24: 1, 29: 2 })
      })
    })
  }
}

test.describe('long names in the summary of a trade', () => {
  for (const width of [280, 360]) {
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 653 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [4, 6, 4, 6] } })

      test('the streets and the player are both readable', async ({ game, page }) => {
        void game
        await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
        await page.goto('/')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        await page.locator('.setup__start').tap()
        const save = await page.evaluate((key) => {
          const envelope = JSON.parse(localStorage.getItem(key)!)
          const last = envelope.game.events.at(-1)
          const assets = (cash: number, properties: number[]) => ({ cash, properties, jailFreeCards: [] })
          envelope.game.owners = { 29: 1 }
          envelope.game.events.push(
            { id: last.id + 1, turn: 1, actorId: 0, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' },
            { id: last.id + 2, turn: 2, actorId: 0, type: 'trade', action: 'accepted', proposerId: 1, recipientId: 0, offer: assets(300, []), request: assets(0, [29]) },
            { id: last.id + 3, turn: 2, actorId: 1, type: 'turnEnded', nextPlayerId: 0, phase: 'roll' },
          )
          return JSON.stringify(envelope)
        }, SAVE)
        await page.addInitScript(([key, value]) => {
          if (sessionStorage.getItem('prepared')) return
          sessionStorage.setItem('prepared', '1')
          localStorage.setItem(key, value)
        }, [SAVE, save])
        await page.reload()
        await page.locator('.setup--saved .setup__start').tap()
        const row = page.locator('.phone-status__recap > li').first()
        await expect(row).toContainText('dostaje Marvin Gardens od: Gracz 1')
        expect(await row.locator('> span').last().evaluate((text) => text.scrollHeight <= text.clientHeight + 1 && text.scrollWidth <= text.clientWidth + 1), 'nothing is cut').toBe(true)
      })
    })
  }
})
