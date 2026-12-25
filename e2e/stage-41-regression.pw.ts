import { selectLanguage } from './helpers'
import { test, expect } from './fixtures'
const locales = {
  en: { language: 'Language', navigation: 'Game panel navigation', game: 'Game', players: 'Players', properties: 'Properties', log: 'Log' },
  pl: { language: 'Język', navigation: 'Nawigacja panelu gry', game: 'Gra', players: 'Gracze', properties: 'Nieruchomości', log: 'Dziennik' },
  es: { language: 'Idioma', navigation: 'Navegación del panel de juego', game: 'Juego', players: 'Jugadores', properties: 'Propiedades', log: 'Registro' },
} as const

const viewports = [
  { name: 'small phone portrait', width: 360, height: 800 },
  { name: 'phone portrait', width: 390, height: 844 },
  { name: 'large phone portrait', width: 412, height: 915 },
  { name: 'tablet portrait', width: 820, height: 1180 },
  { name: 'tablet landscape', width: 1024, height: 768 },
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'desktop', width: 1440, height: 900 },
] as const

for (const language of ['en', 'pl', 'es'] as const) {
  test(`Stage 41 ${language.toUpperCase()} navigation remains accessible across representative viewports`, async ({ game, page }) => {
    await game.startGame()
    await selectLanguage(page, language)
    await expect(page.locator('html')).toHaveAttribute('lang', language)

    const tabNames = [
      locales[language].game,
      locales[language].players,
      locales[language].properties,
      locales[language].log,
    ]

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      const navigation = page.getByRole('tablist', { name: locales[language].navigation })
      await expect(navigation, viewport.name).toBeVisible()
      await expect(navigation.getByRole('tab')).toHaveCount(4)

      for (const [index, name] of tabNames.entries()) {
        const tab = navigation.getByRole('tab', { name, exact: true })
        await expect(tab, `${viewport.name}: ${name}`).toBeVisible()
        // Game closes the other panels and leaves the board; it has no panel of its own.
        const panel = [null, 'mobile-players-panel', 'mobile-properties-panel', 'mobile-log-panel'][index]
        if (panel) await expect(tab).toHaveAttribute('aria-controls', panel)
        else await expect(tab).not.toHaveAttribute('aria-controls')
        await tab.click()
        await expect(tab).toHaveAttribute('aria-selected', 'true')
      }

      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }))
      expect(dimensions.document, `${language} ${viewport.name} horizontal overflow`)
        .toBeLessThanOrEqual(dimensions.viewport)
    }
  })
}

test.use({ e2eConfig: { dice: [2, 3] } })

test('Stage 41 restores localized navigation and owned properties after save/resume', async ({ game, page }) => {
  await game.startGame()
  await game.roll()
  await game.buy()
  await selectLanguage(page, 'pl')
  await page.setViewportSize({ width: 390, height: 844 })

  await page.reload()
  const resume = page.getByRole('button', { name: 'Wznów grę' })
  await expect(resume).toBeVisible()
  await resume.click()

  await expect(page.locator('html')).toHaveAttribute('lang', 'pl')
  const navigation = page.getByRole('tablist', { name: locales.pl.navigation })
  await expect(navigation).toBeVisible()
  await navigation.getByRole('tab', { name: locales.pl.properties }).click()
  await expect(page.locator('#mobile-properties-panel')).toContainText('Reading Railroad')
  await expect(page.locator('#mobile-tab-properties')).toHaveAttribute('aria-selected', 'true')
  await navigation.getByRole('tab', { name: locales.pl.players }).click()
  await expect(page.locator('#mobile-players-panel')).toContainText('Alice')
})
