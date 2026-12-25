import { test, expect } from './fixtures'

const SAVE = 'monopoly.game.save'
const names = ['Aleksandra Konstanc', 'Maksymilian Wolski', 'Bartholomew Smith Jr', 'Esperanza Fernández']

for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 740 }, { width: 412, height: 915 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

      test('the news of auctions shows the whole amount', async ({ game, page }) => {
        void game
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        for (let count = 2; count < 4; count++) await page.locator('.setup__add-player').click()
        for (const [seat, name] of names.entries()) await page.locator('.setup__player-name').nth(seat).fill(name)
        await page.locator('.setup__start').tap()
        await expect(page.locator('.board')).toBeVisible()

        /** Opens the saved game with other events. */
        const withEvents = async (others: boolean) => {
          const save = await page.evaluate(([key, everyone]) => {
            const envelope = JSON.parse(localStorage.getItem(key as string)!)
            const events = envelope.game.events.slice(0, 1)
            const add = (event: object) => events.push({ id: events.length + 1, turn: 1, ...event })
            const won = (bidderId: number, propertyIndex: number) => add({ actorId: bidderId, type: 'auction', action: 'won', bidderId, propertyIndex, amount: 1240 })
            if (everyone) {
              add({ actorId: 0, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' })
              for (const [seat, space] of [[1, 15], [2, 1], [3, 34]]) {
                won(seat, space)
                add({ actorId: seat, type: 'turnEnded', nextPlayerId: (seat + 1) % 4, phase: 'roll' })
              }
            } else won(0, 15)
            Object.assign(envelope.game, { events, owners: everyone ? { 15: 1, 1: 2, 34: 3 } : { 15: 0 } })
            return JSON.stringify(envelope)
          }, [SAVE, others] as const)
          await page.goto('about:blank')
          await page.addInitScript(([key, value]) => { localStorage.setItem(key, value) }, [SAVE, save])
          await page.goto('/')
          await page.locator('.setup--saved .setup__start').tap()
        }
        const cut = (selector: string) => page.locator(selector).evaluateAll((elements) => elements.filter((element) => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1).map((element) => element.textContent))
        const inside = () => page.evaluate(() => {
          const table = document.querySelector('.phone-status')!.getBoundingClientRect()
          const parts = ['.phone-space-card', '.phone-status__roll', '.phone-status__event, .phone-status__recap'].map((selector) => document.querySelector(selector)!.getBoundingClientRect())
          return parts.every((part, index) => part.bottom <= table.bottom + 1 && (index === 0 || part.top >= parts[index - 1].bottom - 1))
        })

        await withEvents(false)
        await expect(page.locator('.phone-status__event')).toContainText('1,240')
        await page.screenshot({ path: `test-results/long-news-${viewport.width}-${locale}.png` })
        expect(await cut('.phone-status__event')).toEqual([])
        expect(await inside()).toBe(true)

        await withEvents(true)
        await expect(page.locator('.phone-status__recap > li')).toHaveCount(3)
        await page.screenshot({ path: `test-results/long-news-recap-${viewport.width}-${locale}.png` })
        expect(await cut('.phone-status__recap > li > span:last-child')).toEqual([])
        expect(await inside()).toBe(true)
      })
    })
  }
}
