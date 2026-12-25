import { test, expect } from './fixtures'

for (const viewport of [{ width: 280, height: 653 }, { width: 360, height: 640 }, { width: 390, height: 740 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3], playerCash: [12345, 1500], propertyOwners: { 6: 0, 8: 0, 9: 0, 16: 0, 18: 0, 5: 0, 12: 0, 21: 1 }, mortgagedProperties: [16] } })

      test('no word breaks and nothing overlaps in the tabs with the text at 150%', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
        await page.locator('.setup__start').click()
        for (const tab of ['properties', 'players', 'log']) {
          await page.locator(`#mobile-tab-${tab}`).click()
          const problems = await page.locator(`#mobile-${tab}-panel`).evaluate((panel) => {
            const found: string[] = []
            const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT)
            for (let text = walker.nextNode(); text; text = walker.nextNode()) {
              if (!text.parentElement!.getClientRects().length || text.parentElement!.closest('.sr-only')) continue
              for (const word of text.textContent!.matchAll(/\S+/g)) {
                const range = document.createRange()
                range.setStart(text, word.index)
                range.setEnd(text, word.index + word[0].length)
                if (new Set(Array.from(range.getClientRects(), (line) => Math.round(line.top))).size > 1) found.push(`broken: ${word[0]}`)
              }
            }
            const [owner, bank] = ['.panel__properties-owner > span:last-child', '.panel__bank-supply p'].map((selector) => panel.querySelector(selector)?.getBoundingClientRect())
            if (owner && bank && owner.right > bank.left && owner.bottom > bank.top + 1) found.push('the name lies on the bank')
            return found
          })
          expect(problems, tab).toEqual([])
          await page.screenshot({ path: `test-results/large-tabs-${tab}-${viewport.width}-${locale}.png` })
        }
      })
    })
  }
}
