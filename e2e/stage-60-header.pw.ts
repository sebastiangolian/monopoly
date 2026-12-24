import { test, expect } from './fixtures'

// Stage 60: one compact, aligned header row with the version still visible.
// During a game on a phone the players' cards take the title's place (phone-one-screen).

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [
  { width: 1440, height: 900, maxHeight: 72 },
] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test(`${viewport.width}x${viewport.height}: title, version and controls share one row`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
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
        await expect(page.locator('.board')).toBeVisible()
        await expect(page.locator('.header__version'), `${label}: version`).toBeVisible()
        await expect(page.locator('.header__version')).toHaveText(/^v\d+\.\d+\.\d+$/)

        const m = await page.evaluate(() => {
          const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          const centre = (rect: DOMRect) => Math.round(rect.top + rect.height / 2)
          const title = box('.header__title')
          const version = box('.header__version')
          return {
            header: Math.round(box('.header').height),
            title: centre(title),
            language: centre(box('.header__language select')),
            settings: centre(box('.header__settings-button')),
            versionInsideTitle: version.top >= title.top - 1 && version.bottom <= title.bottom + 1,
            titleLeftOfControls: title.right < box('.header__language select').left,
          }
        })
        const detail = JSON.stringify(m)
        expect(m.header, `${label}: header height (${detail})`).toBeLessThanOrEqual(viewport.maxHeight)
        expect(Math.abs(m.title - m.language), `${label}: title vs language (${detail})`).toBeLessThanOrEqual(6)
        expect(Math.abs(m.settings - m.language), `${label}: settings vs language (${detail})`).toBeLessThanOrEqual(6)
        expect(m.versionInsideTitle, `${label}: version on the title line (${detail})`).toBe(true)
        expect(m.titleLeftOfControls, `${label}: title left of the controls (${detail})`).toBe(true)
      }
    }
  })
}
