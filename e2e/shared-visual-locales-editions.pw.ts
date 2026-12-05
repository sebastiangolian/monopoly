import { test, expect } from './fixtures'

test('setup and active game remain axe-clean across every language and board edition', async ({ page }) => {
  const locales = [
    { code: 'en', label: 'Language' },
    { code: 'pl', label: 'Język' },
    { code: 'es', label: 'Idioma' },
  ] as const
  const editions = ['usa', 'europe', 'poland'] as const
  let languageLabel = 'Language'

  for (const locale of locales) {
    for (const edition of editions) {
      await page.goto('/')
      await page.getByLabel(languageLabel, { exact: true }).selectOption(locale.code)
      languageLabel = locale.label
      await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })

      const setupAudit = await page.evaluate(() => window.axe.run(document))
      expect(
        setupAudit.violations,
        `setup ${locale.code}/${edition}: ${JSON.stringify(setupAudit.violations, null, 2)}`,
      ).toEqual([])

      await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
      await expect(page.locator('.board')).toBeVisible()

      const gameAudit = await page.evaluate(() => window.axe.run(document))
      expect(
        gameAudit.violations,
        `game ${locale.code}/${edition}: ${JSON.stringify(gameAudit.violations, null, 2)}`,
      ).toEqual([])
    }
  }
})

declare global {
  interface Window {
    axe: {
      run: (context: Document) => Promise<{
        violations: Array<{ id: string; impact: string | null; nodes: Array<{ failureSummary: string | null }> }>
      }>
    }
  }
}
