import { test, expect } from './fixtures'

// On phones the Properties tab is a short, readable list: one row per property with only the
// actions that are available now.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = [
  { code: 'en', group: 'Pink', build: 'Build house', mortgage: 'Mortgage — ' },
  { code: 'pl', group: 'Różowe', build: 'Zbuduj dom', mortgage: 'Zastaw — ' },
  { code: 'es', group: 'Rosa', build: 'Construir casa', mortgage: 'Hipotecar — ' },
] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale.code}`, () => {
      // Two complete groups (brown with houses, pink without), an incomplete one and a mortgaged railroad.
      test.use({
        viewport, hasTouch: true, isMobile: true,
        e2eConfig: { ownedProperties: [1, 3, 11, 13, 14, 21, 5], buildings: { 1: 2, 3: 3 }, mortgagedProperties: [5] },
      })

      test('lists every property compactly and builds a house', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale.code}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale.code)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
          await page.locator('#mobile-tab-properties').tap()

          const panel = page.locator('.panel__properties')
          const layout = await panel.evaluate((element) => {
            const items = Array.from(element.querySelectorAll<HTMLElement>('.panel__property-item'))
            const buttons = Array.from(element.querySelectorAll<HTMLButtonElement>('.panel__property-actions button')).filter((button) => button.offsetParent !== null)
            return {
              tallest: Math.max(...items.map((item) => item.getBoundingClientRect().height)),
              disabledShown: buttons.filter((button) => button.disabled).length,
              small: buttons.filter((button) => button.getBoundingClientRect().height < 44).length,
              cut: items.filter((item) => item.scrollWidth > item.clientWidth + 1).length,
            }
          })
          expect(layout.tallest, `${label}: ${JSON.stringify(layout)}`).toBeLessThanOrEqual(125)
          expect(layout, `${label}: ${JSON.stringify(layout)}`).toMatchObject({ disabledShown: 0, small: 0, cut: 0 })
          await expect(panel.getByRole('heading', { name: `${locale.group} 3/3` }), label).toBeVisible()

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.panel__properties'))
          expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])

          const street = panel.locator('[data-space-index="11"]')
          await expect(street.getByRole('button', { name: locale.mortgage }), label).toBeVisible()
          await street.getByRole('button', { name: locale.build }).tap()
          await expect(street, label).toHaveAttribute('data-development-level', '1')
          await expect(street.getByRole('button', { name: locale.mortgage }), `${label}: a group with houses cannot be mortgaged`).toHaveCount(0)
        }
      })
    })
  }
}
