import { test, expect } from './fixtures'

// Four players, one line of news for each of the others and the time that is left: the least room a space card can have.
const PURCHASABLE = [1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 24, 25, 26, 27, 28, 29, 31, 32, 34, 35, 37, 39]

for (const [width, height, locale, edition] of [[360, 560, 'pl', 'poland'], [320, 568, 'es', 'europe'], [360, 560, 'en', 'usa'], [320, 568, 'en', 'usa'], [320, 568, 'pl', 'poland'], [280, 653, 'pl', 'europe'], [390, 740, 'es', 'poland']] as const) {
  test.describe(`${width}x${height} ${locale} ${edition}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })
    test('the card of a space is whole on a full table', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator(`input[name="board-edition"][value="${edition}"]`).check({ force: true })
      for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').click()
      await page.locator('.setup__player-name').nth(2).fill('Aleksandra Konstancja')
      await page.locator('.setup__start').click()
      const started = await page.evaluate(() => localStorage.getItem('monopoly.game.save')!)
      // A street, a railroad and both utilities.
      for (const state of ['rent', 'mortgaged', 'free']) for (const position of [1, 5, 12, 28]) {
        await page.goto('icon.svg')
        await page.evaluate(([raw, state, position, spaces]) => {
          const save = JSON.parse(raw)
          const { events, players } = save.game
          const add = (event: object) => events.push({ id: events.length + 1, turn: events.at(-1).turn, ...event })
          for (const id of [0, 1, 2, 3]) {
            add({ type: 'propertyPurchased', actorId: id, propertyIndex: [6, 8, 9, 11][id], price: 100 })
            add({ type: 'turnEnded', actorId: id, nextPlayerId: (id + 1) % 4, phase: 'roll' })
          }
          Object.assign(save.game, {
            current: 0, phase: 'roll', dice: null, timeLimit: 60,
            owners: state === 'free' ? {} : Object.fromEntries(spaces.map((index) => [index, 2])),
            mortgaged: state === 'mortgaged' ? [position] : [],
          })
          players[0].position = position
          localStorage.setItem('monopoly.game.save', JSON.stringify(save))
        }, [started, state, position, PURCHASABLE] as const)
        await page.goto('/')
        await page.locator('.setup--saved .setup__start').click()
        await expect(page.locator('.phone-status__recap li')).toHaveCount(3)
        const wrong = await page.locator('.phone-space-card').evaluate((card) => {
          const box = card.getBoundingClientRect()
          const range = document.createRange()
          const found: string[] = []
          for (const words of card.querySelectorAll('.phone-status__space, .phone-space-card__detail > span:last-child')) {
            range.selectNodeContents(words)
            const lines = [...range.getClientRects()]
            if (lines.length === 0 || lines.some((line) => line.bottom > box.bottom + 0.5 || line.right > box.right || line.left < box.left)) found.push(`cut: ${words.textContent}`)
          }
          const owner = card.querySelector('.phone-space-card__owner')
          if (owner && owner.clientWidth / parseFloat(getComputedStyle(owner).fontSize) < 4) found.push(`too little of the name beside: ${card.textContent}`)
          const dice = document.querySelector('.phone-status__dice')!.getBoundingClientRect()
          if (dice.top < box.bottom - 1) found.push('the card lies on the dice')
          if (document.querySelector('.phone-status__recap')!.getBoundingClientRect().top < dice.bottom - 1) found.push('the news lies on the dice')
          return found
        })
        expect(wrong, `${state} ${position}`).toEqual([])
        if (position === 12 || position === 5) await page.screenshot({ path: `test-results/low-${width}-${locale}-${state}-${position}.png` })
      }
    })
  })
}
