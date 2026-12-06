import { test, expect } from './fixtures'

type AxeResult = {
  violations: Array<{
    id: string
    impact: string | null
    nodes: Array<{ failureSummary: string | null }>
  }>
}

declare global {
  interface Window {
    axe: {
      run: (context: Document) => Promise<AxeResult>
    }
  }
}

test('setup and active game have no axe-core accessibility violations', async ({ game, page }) => {
  await page.goto('/')
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })

  const setupAudit = await page.evaluate(() => window.axe.run(document))
  expect(setupAudit.violations, JSON.stringify(setupAudit.violations, null, 2)).toEqual([])

  await game.startGame({ players: ['Alice', 'Bob'] })
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const gameAudit = await page.evaluate(() => window.axe.run(document))
  expect(gameAudit.violations, JSON.stringify(gameAudit.violations, null, 2)).toEqual([])
})

test('wake-lock hint meets WCAG AA text contrast in an active game', async ({ game, page }) => {
  await game.startGame({ players: ['Alice', 'Bob'] })
  // Stage 53: the preference lives in the header's Settings menu.
  await page.locator('.header__settings-button').click()

  const contrast = await page.locator('.pwa-wake-lock__hint').evaluate((hint) => {
    const parse = (value: string) => value.match(/[\d.]+/g)!.slice(0, 3).map(Number)
    const luminance = (value: string) => {
      const [red, green, blue] = parse(value).map((channel) => {
        const normalized = channel / 255
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue
    }
    const foreground = getComputedStyle(hint).color
    const menu = hint.closest('.header__settings-menu') ?? document.body
    const background = getComputedStyle(menu).backgroundColor
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
    return {
      ratio: (values[0] + 0.05) / (values[1] + 0.05),
      opacity: getComputedStyle(hint).opacity,
      foreground,
      background,
    }
  })

  expect(contrast.opacity).toBe('1')
  expect(contrast.ratio, JSON.stringify(contrast)).toBeGreaterThanOrEqual(4.5)
})


test('Stage 41 navigation and board remain axe-clean in EN/PL/ES across phone, landscape and desktop', async ({ game, page }) => {
  const locales = [
    { code: 'en', label: 'Language', navigation: 'Game panel navigation' },
    { code: 'pl', label: 'Język', navigation: 'Nawigacja panelu gry' },
    { code: 'es', label: 'Idioma', navigation: 'Navegación del panel de juego' },
  ] as const
  const viewports = [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 },
  ] as const

  await game.startGame()
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })

  // The language select is labelled in the language shown before the switch.
  let languageLabel = 'Language'
  for (const locale of locales) {
    await page.getByLabel(languageLabel, { exact: true }).selectOption(locale.code)
    languageLabel = locale.label
    await expect(page.locator('html')).toHaveAttribute('lang', locale.code)

    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await expect(page.getByRole('tablist', { name: locale.navigation })).toBeVisible()
      const audit = await page.evaluate(() => window.axe.run(document))
      expect(
        audit.violations,
        `${locale.code} at ${viewport.width}x${viewport.height}: ${JSON.stringify(audit.violations, null, 2)}`,
      ).toEqual([])
    }
  }
})
