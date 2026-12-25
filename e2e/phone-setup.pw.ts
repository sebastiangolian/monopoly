import { test, expect } from './fixtures'

// The new game screen on a phone: Start game is always in view, and a two-player setup needs no scrolling.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of [{ width: 390, height: 740 }, { width: 390, height: 664 }, { width: 360, height: 640 }]) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true })

      test('two players fit on one screen; four with a computer keep Start game in view', async ({ page }) => {
        const label = `${viewport.width} ${locale}`
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
        const start = page.locator('.setup__start')
        const layout = () => page.locator('form.setup').evaluate((form) => {
          const targets = Array.from(form.querySelectorAll('button, .setup__segmented label, .setup__edition, input[type="text"], select'))
          return {
            pageScrolls: document.documentElement.scrollHeight > window.innerHeight,
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            small: targets.filter((target) => target.getBoundingClientRect().height < 44).length,
            cut: Array.from(form.querySelectorAll('.setup__segmented label, .setup__edition strong')).filter((text) => text.scrollWidth > text.clientWidth + 1).length,
            narrowestName: Math.min(...Array.from(form.querySelectorAll('.setup__player-name')).map((input) => input.getBoundingClientRect().width)),
          }
        })
        const two = await layout()
        expect(two, `${label}: ${JSON.stringify(two)}`).toMatchObject({ pageScrolls: false, overflow: false, small: 0, cut: 0 })
        expect(two.narrowestName, label).toBeGreaterThanOrEqual(100)
        await expect(start, label).toBeInViewport({ ratio: 1 })

        await page.locator('.setup__add-player').tap()
        await page.locator('.setup__add-player').tap()
        await page.locator('input[name="player-controller-3"][value="computer"]').check()
        const four = await layout()
        expect(four, `${label}: ${JSON.stringify(four)}`).toMatchObject({ overflow: false, small: 0, cut: 0 })
        await page.evaluate(() => window.scrollTo(0, 0))
        await expect(start, `${label}: four players`).toBeInViewport({ ratio: 1 })

        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('form.setup'))
        expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])

        await start.tap()
        await expect(page.locator('.board'), label).toBeVisible()
      })
    })
  }
}

for (const viewport of [{ width: 390, height: 740 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) {
  test.describe(`computers at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })
    test('the difficulty stands beside its label in every language', async ({ page }) => {
      await page.goto('/')
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      for (const language of ['en', 'pl', 'es']) {
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(language)
        const row = (await page.locator('.setup__difficulty').boundingBox())!
        const select = (await page.locator('.setup__difficulty select').boundingBox())!
        expect(row.height, `${language}: one row`).toBeLessThanOrEqual(select.height + 4)
        expect(select.height, `${language}: large enough to tap`).toBeGreaterThanOrEqual(40)
      }
    })
  })
}
