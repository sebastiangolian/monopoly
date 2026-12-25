import { test, expect } from './fixtures'

// Stage 54: the board and the Game tab fit a laptop screen; zoom controls only where useful.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
  test(`${viewport.width}x${viewport.height}: board and action bar visible without page scroll, no zoom bar`, async ({ page }) => {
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
        await expect(page.locator('.board')).toBeVisible()

        const metrics = await page.evaluate(() => {
          const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
          return {
            scrollHeight: document.documentElement.scrollHeight,
            innerHeight: window.innerHeight,
            boardBottom: Math.round(box('.board-viewport__stage').bottom),
            boardSize: Math.round(box('.board-viewport__stage').width),
            barBottom: Math.round(box('.mobile-action-bar').bottom),
          }
        })
        expect(metrics.scrollHeight, `${label}: page scrolls (${JSON.stringify(metrics)})`).toBeLessThanOrEqual(metrics.innerHeight)
        expect(metrics.boardBottom, `${label}: board bottom (${JSON.stringify(metrics)})`).toBeLessThanOrEqual(metrics.innerHeight)
        expect(metrics.barBottom, `${label}: action bar (${JSON.stringify(metrics)})`).toBeLessThanOrEqual(metrics.innerHeight)
        await expect(page.locator('.board-viewport__controls'), `${label}: zoom bar over an unzoomed board`).toHaveCSS('opacity', '0')
      }
    }
  })
}

test('phones keep the zoom bar and disabled zoom buttons use the shared disabled style', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const names = page.locator('form.setup input[type="text"]')
  await names.nth(0).fill('Anna')
  await names.nth(1).fill('Bartek')
  await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

  await expect(page.locator('.board-viewport__controls')).toBeVisible()
  const zoomOut = page.getByRole('button', { name: 'Zoom out' })
  await expect(zoomOut).toBeDisabled()
  const style = await zoomOut.evaluate((button) => {
    const computed = getComputedStyle(button)
    const probe = document.createElement('div')
    probe.style.background = 'var(--color-disabled-bg)'
    document.body.append(probe)
    const expected = getComputedStyle(probe).backgroundColor
    probe.remove()
    return { opacity: computed.opacity, background: computed.backgroundColor, expected }
  })
  expect(style.opacity, JSON.stringify(style)).toBe('1')
  expect(style.background, JSON.stringify(style)).toBe(style.expected)
})
