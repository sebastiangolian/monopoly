import { test, expect } from './fixtures'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

const words = {
  en: ['Aleksandra gets the whole colour: Red', 'Maksymilian gets the whole colour: Yellow'],
  pl: ['Aleksandra zbierze cały kolor: Czerwone', 'Maksymilian zbierze cały kolor: Żółte'],
  es: ['Aleksandra tendrá todo el color: Rojo', 'Maksymilian tendrá todo el color: Amarillo'],
} as const

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      const phone = viewport.width < 1000
      // Each is one street short of a colour, and the other has it.
      test.use({ viewport, hasTouch: true, isMobile: phone, e2eConfig: { dice: [1, 3], propertyOwners: { 21: 0, 23: 0, 24: 1, 26: 1, 27: 1, 29: 0 } } })

      test('a trade says who gets a whole colour', async ({ game, page }) => {
        void game
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        await page.locator('.setup__start').click()
        await page.locator('.mobile-action-bar__trade').last().click()

        const form = page.locator('.trade-form')
        const lines = form.locator('.trade-outcome > li')
        await expect(lines).toHaveCount(0)
        await form.locator('label').filter({ hasText: /^Illinois/ }).click()
        await expect(lines).toHaveText([words[locale][0]])
        await form.locator('label').filter({ hasText: /^Marvin/ }).click()
        await expect(lines).toHaveText([...words[locale]])
        const whole = (selector: string) => page.locator(selector).evaluateAll((elements) => elements.every((element) => {
          const box = element.getBoundingClientRect()
          return element.scrollWidth <= element.clientWidth + 1 && box.left >= 0 && box.right <= innerWidth
        }))
        expect(await whole('.trade-form .trade-outcome > li')).toBe(true)
        await lines.last().scrollIntoViewIfNeeded()
        await page.screenshot({ path: `test-results/trade-outcome-form-${viewport.width}-${locale}.png` })
        await form.locator('button[type="submit"]').click()

        await page.locator('.panel__trade-reveal').click()
        const offer = page.locator('.panel__trade-handover')
        await expect(offer.locator('.trade-outcome > li')).toHaveText([...words[locale]])
        expect(await whole('.panel__trade-handover .trade-outcome > li')).toBe(true)
        for (const button of await offer.locator('.panel__trade-actions button').all()) await expect(button).toBeInViewport({ ratio: 1 })
        const broken = await offer.locator('h3, .panel__trade-actions button').evaluateAll((elements) => elements.flatMap((element) => {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
          const words: string[] = []
          for (let text = walker.nextNode(); text; text = walker.nextNode()) for (const word of text.textContent!.matchAll(/\S+/g)) {
            const range = document.createRange()
            range.setStart(text, word.index)
            range.setEnd(text, word.index + word[0].length)
            if (range.getClientRects().length > 1) words.push(word[0])
          }
          return words
        }))
        expect(broken, 'words broken in the middle').toEqual([])
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__trade-handover'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/trade-outcome-${viewport.width}-${locale}.png` })
      })
    })
  }
}

test.describe('an offer with the text at 150%', () => {
  for (const viewport of [{ width: 280, height: 653 }, { width: 320, height: 640 }, { width: 844, height: 390 }]) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], propertyOwners: { 21: 0, 23: 0, 24: 1, 26: 1, 27: 1, 29: 0 } } })

      test('opens at its top', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript(() => localStorage.setItem('monopoly-language', 'es'))
        await page.goto('/')
        await page.locator('.setup__start').click()
        await page.locator('.mobile-action-bar__trade').click()
        const form = page.locator('.trade-form')
        await form.locator('label').filter({ hasText: /^Illinois/ }).click()
        await form.locator('label').filter({ hasText: /^Marvin/ }).click()
        await form.locator('button[type="submit"]').click()
        // A tap where the last one was is ignored for a moment.
        await page.waitForTimeout(600)
        await page.locator('.panel__trade-reveal').click()
        const heading = page.locator('#trade-handover-heading')
        await expect(page.locator('.panel__trade-handover .trade-outcome > li')).toHaveCount(2)
        await page.waitForTimeout(300)
        await expect(heading).toBeInViewport({ ratio: 1 })
        await page.screenshot({ path: `test-results/trade-offer-large-${viewport.width}.png` })
      })
    })
  }
})

test.describe('a mortgaged street in an offer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, e2eConfig: { dice: [1, 3], propertyOwners: { 24: 0 }, mortgagedProperties: [24] } })

  test('is marked on a computer screen too', async ({ game, page }) => {
    await game.startGame()
    await page.locator('.mobile-action-bar__trade').click()
    const form = page.locator('.trade-form')
    await form.locator('label').filter({ hasText: /^Illinois/ }).click()
    await form.locator('button[type="submit"]').click()
    await page.locator('.panel__trade-reveal').click()
    await expect(page.locator('.panel__trade-handover')).toContainText(/Illinois Avenue \(mortgaged\)/i)
  })
})
