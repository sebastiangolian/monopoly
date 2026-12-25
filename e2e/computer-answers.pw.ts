import { test, expect } from './fixtures'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const words = {
  en: { more: 'Leo wants more in return.', fears: 'Leo wants more, because you would own a whole colour.', likes: 'Leo likes this offer.' },
  pl: { more: 'Leo chce więcej w zamian.', fears: 'Leo chce więcej, bo zbierzesz cały kolor.', likes: 'Leo chętnie przyjmie tę ofertę.' },
  es: { more: 'Leo quiere más a cambio.', fears: 'Leo quiere más, porque tendrías todo un color.', likes: 'A Leo le gusta esta oferta.' },
} as const

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      const phone = viewport.width < 1000
      // The person needs Illinois Avenue for the red group; Leo has it, and Reading Railroad.
      test.use({ viewport, hasTouch: true, isMobile: phone, e2eConfig: { dice: [1, 3], propertyOwners: { 5: 1, 21: 0, 23: 0, 24: 1 } } })

      test('the form says what a computer thinks of the offer', async ({ game, page }) => {
        void game
        const t = words[locale]
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('input[name="player-controller-1"][value="computer"]').evaluate((input: HTMLInputElement) => input.click())
        await page.locator('.setup__player-name').nth(1).fill('Leo')
        await page.locator('.setup__start').click()
        await page.locator(phone ? '.mobile-action-bar__trade' : '.panel__navigation-trade').first().click()

        const form = page.locator('.trade-form')
        const answer = form.locator('.trade-form__answer')
        await expect(answer).toHaveText('')
        const railroad = form.locator('label').filter({ hasText: /^Reading/ })
        await railroad.click()
        await expect(answer).toHaveText(t.more)
        await form.locator('#trade-offer-cash').fill('600')
        await expect(answer).toHaveText(t.likes)
        await railroad.click()
        await form.locator('#trade-offer-cash').fill('300')
        await form.locator('label').filter({ hasText: /^Illinois/ }).click()
        await expect(answer).toHaveText(t.fears)
        await answer.scrollIntoViewIfNeeded()
        expect(await answer.evaluate((element) => element.scrollWidth <= element.clientWidth + 1 && element.getBoundingClientRect().right <= innerWidth)).toBe(true)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.trade-form'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/computer-answers-${viewport.width}-${locale}.png` })

        // It keeps its word.
        await form.locator('#trade-offer-cash').fill('1200')
        await expect(answer).toHaveText(t.likes)
        await form.locator('button[type="submit"]').click()
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save')!).game.owners[24]), { timeout: 10_000 }).toBe(0)
      })
    })
  }
}
