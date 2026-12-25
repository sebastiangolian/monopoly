import { test, expect } from './fixtures'

// Stage 60: one compact, aligned header row with the version still visible.
// During a game the players' cards take the title's place and the version moves to the Settings menu.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const

test.use({ viewport: { width: 1440, height: 900 } })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

test('the start screen shows the title, version and language in one row', async ({ page }) => {
  await page.goto('/')
  for (const locale of locales) {
    await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
    await expect(page.locator('.header__version')).toHaveText(/^v\d+\.\d+\.\d+$/)
    const [title, version, language] = await Promise.all(['.header__title', '.header__version', '.header__language select']
      .map(async (selector) => (await page.locator(selector).boundingBox())!))
    const centre = (box: { y: number; height: number }) => box.y + box.height / 2
    expect(Math.abs(centre(title) - centre(language)), `${locale}: title vs language`).toBeLessThanOrEqual(6)
    expect(version.y, `${locale}: version on the title line`).toBeGreaterThanOrEqual(title.y - 1)
    expect(version.y + version.height, `${locale}: version on the title line`).toBeLessThanOrEqual(title.y + title.height + 1)
    expect(title.x + title.width, `${locale}: title left of the language`).toBeLessThan(language.x)
  }
})

test('during a game the first player and Settings share one row and the version is in the menu', async ({ page }) => {
  for (const locale of locales) {
    for (const edition of editions) {
      const label = `${locale}/${edition}`
      await page.goto('/')
      await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
      await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
      await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
      await expect(page.locator('.board')).toBeVisible()
      const settings = page.locator('.header__settings-button')
      const card = (await page.locator('.player-hud__card').first().boundingBox())!
      const button = (await settings.boundingBox())!
      expect(card.x + card.width, `${label}: cards left of Settings`).toBeLessThanOrEqual(button.x + 1)
      expect(Math.abs(card.y - button.y), `${label}: first card vs Settings`).toBeLessThanOrEqual(8)
      await settings.click()
      await expect(page.locator('.header__settings-menu .header__version'), `${label}: version`).toHaveText(/^v\d+\.\d+\.\d+$/)
      await expect(page.locator('.header__settings-menu .header__version'), `${label}: version`).toBeVisible()
    }
  }
})
