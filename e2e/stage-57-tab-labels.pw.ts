import { test, expect } from './fixtures'

// Stage 57: panel tab labels never break inside a word.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test(`${viewport.width}x${viewport.height}: every tab label fits on one line`, async ({ page }) => {
    await page.setViewportSize(viewport)
    for (const locale of locales) {
      for (const edition of editions) {
        const label = `${viewport.width}x${viewport.height} ${locale}/${edition}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        const names = page.locator('form.setup input[type="text"]')
        await names.nth(0).fill('Anna')
        await names.nth(1).fill('Bartek')
        await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
        await expect(page.getByRole('tablist')).toBeVisible()

        const tabs = await page.getByRole('tab').evaluateAll((buttons) => buttons.map((button) => {
          const range = document.createRange()
          range.selectNodeContents(button.querySelector('span')!)
          const lines = new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size
          return { text: button.textContent ?? '', lines, scrollWidth: button.scrollWidth, clientWidth: button.clientWidth }
        }))
        expect(tabs, `${label}: four tabs`).toHaveLength(4)
        for (const tab of tabs) {
          expect(tab.lines, `${label}: "${tab.text}" renders on ${tab.lines} lines`).toBe(1)
          expect(tab.scrollWidth, `${label}: "${tab.text}" is ${tab.scrollWidth}px wide in a ${tab.clientWidth}px tab`).toBeLessThanOrEqual(tab.clientWidth)
        }
        const list = await page.getByRole('tablist').evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }))
        expect(list.scrollWidth, `${label}: tab list content ${list.scrollWidth}px in ${list.clientWidth}px`).toBeLessThanOrEqual(list.clientWidth)
      }
    }
  })
}
