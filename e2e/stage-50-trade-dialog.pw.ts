import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { settled } from './helpers'

// Stage 50: the trade form opens on demand in a dialog / sheet and has no glued labels.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [
  { name: 'desktop', width: 1440, height: 900, opener: '.mobile-action-bar__trade' },
  { name: 'phone', width: 390, height: 844, opener: '.mobile-action-bar__trade' },
] as const

async function startGame(page: Page, locale: string, edition: string) {
  await page.goto('/')
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  const names = page.locator('form.setup input[type="text"]')
  await names.nth(0).fill('Anna')
  await names.nth(1).fill('Bartek')
  await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
  await expect(page.locator('.board')).toBeVisible()
}

/** Every block inside a "You give / You receive" column sits below the previous one. */
function gluedBlocks(page: Page) {
  return page.locator('.trade-form fieldset').evaluateAll((fieldsets) => fieldsets.flatMap((fieldset) => {
    const blocks = Array.from(fieldset.children).filter((child) => child.tagName !== 'LEGEND')
    const problems: string[] = []
    for (let i = 1; i < blocks.length; i++) {
      const previous = blocks[i - 1].getBoundingClientRect()
      const current = blocks[i].getBoundingClientRect()
      if (current.top < previous.bottom - 1) {
        problems.push(`"${blocks[i].textContent?.trim().slice(0, 40)}" (top ${Math.round(current.top)}) overlaps the line of "${blocks[i - 1].textContent?.trim().slice(0, 40)}" (bottom ${Math.round(previous.bottom)})`)
      }
    }
    return problems
  }))
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test.describe(`${viewport.name} trade dialog`, () => {
    // Anna owns Baltic Avenue and Reading Railroad; Bartek owns nothing.
    test.use({ e2eConfig: { propertyOwners: { 3: 0, 5: 0 } } })

    // A test for every language: nine new games in one test took nearly all of its 30 seconds on the CI machines.
    for (const locale of locales) {
      test(`${locale} › opens only on demand, has no glued labels and returns focus when closed`, async ({ game, page }) => {
        void game // installs the fixture before the app loads
        await page.setViewportSize({ width: viewport.width, height: viewport.height })
        for (const edition of editions) {
          const label = `${viewport.name} ${locale}/${edition}`
          await startGame(page, locale, edition)
          const form = page.locator('[data-game-sheet="trade-create"]')
          await expect(form, `${label}: the Game tab renders no trade form before Propose trade`).toHaveCount(0)

          const opener = page.locator(viewport.opener)
          await opener.click()
          await expect(form, `${label}: trade dialog`).toBeVisible()
          await expect(form).toHaveAttribute('role', 'dialog')
          await expect(form).toHaveAttribute('aria-modal', 'true')
          expect(await gluedBlocks(page), `${label}: no partner chosen`).toEqual([])
          await expect(form.locator('.trade-form__chips .trade-form__chip'), `${label}: Anna's property chips`).toHaveCount(2)

          await form.getByRole('radio', { name: /Bartek/ }).check()
          expect(await gluedBlocks(page), `${label}: partner chosen`).toEqual([])
          await expect(form.locator('.trade-form__empty'), `${label}: Bartek has no properties`).toHaveCount(1)

          await (await settled(form)).locator('.mobile-game-sheet__close').click()
          await expect(form, `${label}: closed`).toHaveCount(0)
          await expect(opener, `${label}: focus returns to the opener`).toBeFocused()
        }
      })
    }
  })
}
