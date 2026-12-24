import { test, expect } from './fixtures'

const languages = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const widths = [320, 420, 600, 1280] as const

test.describe('Stage 44 manage-properties responsive layout', () => {
  test.use({
    e2eConfig: {
      ownedProperties: [1, 3, 5, 6, 12, 32],
      buildings: { 1: 1 },
      mortgagedProperties: [3],
    },
  })

  test('captures all editions and languages at phone, tablet and desktop widths', async ({ page, game }) => {
    void game
    test.setTimeout(180_000)
    await page.addInitScript(() => window.localStorage.clear())
    for (const language of languages) {
      for (const edition of editions) {
        await page.setViewportSize({ width: 600, height: 900 })
        await page.goto('/')
        await page.locator('.header__language select').selectOption('en')
        await page.getByLabel('Player 1 name').fill('Alice')
        await page.getByLabel('Player 2 name').fill('Bob')
        await page.locator('.header__language select').selectOption(language)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.locator('.setup button[type="submit"]').click()

        const propertiesTab = page.locator('#mobile-tab-properties')
        const panel = page.locator('.panel__properties')
        if (await propertiesTab.isVisible() && await propertiesTab.getAttribute('aria-selected') !== 'true') {
          await propertiesTab.click()
        }
        await expect(panel).toBeVisible()
        await expect(panel.locator('.panel__property-item')).toHaveCount(6)
        await expect(panel.locator('.panel__property-group--railroad .panel__property-item')).toHaveCount(1)
        await expect(panel.locator('.panel__property-group--utility .panel__property-item')).toHaveCount(1)
        const groupTypes = await panel.locator('.panel__property-group').evaluateAll((groups) =>
          groups.map((group) => [...group.classList].find((className) => className.startsWith('panel__property-group--'))?.replace('panel__property-group--', '')),
        )
        expect(groupTypes.slice(0, -2).every((type) => type === 'property')).toBe(true)
        expect(groupTypes.slice(-2)).toEqual(['railroad', 'utility'])
        await expect(panel.locator('.panel__property-status')).toHaveCount(6)
        await expect(panel.locator('[data-space-index="1"]')).toHaveAttribute('data-development-level', '1')
        await expect(panel.locator('[data-space-index="3"]')).toHaveAttribute('data-mortgaged', 'true')
        await expect(panel.locator('[data-space-index="6"]')).toHaveAttribute('data-development-level', '0')
        await expect(panel.locator('[data-space-index="5"]')).toHaveCount(1)
        if (edition === 'poland') {
          await expect(panel.locator('[data-space-index="32"] .panel__property-name')).toHaveText('Gorzów Wielkopolski')
        } else {
          await expect(panel.locator('[data-space-index="32"] .panel__property-name')).toBeVisible()
        }

        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 })
          if (await propertiesTab.isVisible() && await propertiesTab.getAttribute('aria-selected') !== 'true') {
            await propertiesTab.click()
          }
          await expect(panel).toBeVisible()

          const layout = await panel.evaluate((element) => {
            const panelRect = element.getBoundingClientRect()
            const cards = [...element.querySelectorAll<HTMLElement>('.panel__property-card')]
            const actions = [...element.querySelectorAll<HTMLElement>('.panel__property-actions')]
            // Phones held upright list only the actions available now, side by side.
            const phone = window.matchMedia('(max-width: 599px) and (orientation: portrait)').matches
            const buttons = [...element.querySelectorAll<HTMLButtonElement>('.panel__property-actions button')]
              .filter((button) => !phone || !button.disabled)
            return {
              clientWidth: element.clientWidth,
              scrollWidth: element.scrollWidth,
              documentWidth: document.documentElement.scrollWidth,
              viewportWidth: window.innerWidth,
              cardsFit: cards.every((card) => card.scrollWidth <= card.clientWidth),
              buttonsFit: buttons.every((button) => {
                const rect = button.getBoundingClientRect()
                const card = button.closest('.panel__property-card')?.getBoundingClientRect()
                return rect.left >= panelRect.left - 1 && rect.right <= panelRect.right + 1 &&
                  Boolean(card && rect.left >= card.left - 1 && rect.right <= card.right + 1) &&
                  rect.width > 0
              }),
              touchButtonHeights: buttons.map((button) => Math.round(button.getBoundingClientRect().height * 100) / 100),
              touchButtonsMeetMinimumHeight: window.innerWidth > 600 || buttons.every((button) =>
                button.getBoundingClientRect().height >= 44,
              ),
              textFitsLongestWord: [...element.querySelectorAll<HTMLElement>(
                'h2, h3, p, strong, span, dt, dd, button',
              )].every((textElement) => {
                const rect = textElement.getBoundingClientRect()
                // Text for screen readers only takes no room.
                if (textElement.closest('.sr-only') || textElement.querySelector('.sr-only')) return true
                if (rect.width <= 0 || !textElement.textContent?.trim()) return true
                const style = getComputedStyle(textElement)
                if (style.display === 'none' || style.visibility === 'hidden') return true
                const canvas = document.createElement('canvas')
                const context = canvas.getContext('2d')
                if (!context) return false
                context.font = style.font
                const words = textElement.textContent.trim().split(/\s+/)
                const longestWordWidth = Math.max(...words.map((word) => context.measureText(word).width))
                return rect.width + 1 >= longestWordWidth
              }),
              narrowActionsAreStacked: !phone && panelRect.width > 0 && panelRect.width <= 544
                ? actions.every((action) => getComputedStyle(action).display === 'grid' &&
                    [...action.querySelectorAll('button')].every((button) => button.getBoundingClientRect().width >= action.clientWidth - 1))
                : true,
            }
          })

          expect(layout.scrollWidth, `${edition}/${language}/${width}: property panel horizontal overflow`).toBeLessThanOrEqual(layout.clientWidth)
          expect(layout.documentWidth, `${edition}/${language}/${width}: page horizontal overflow`).toBeLessThanOrEqual(layout.viewportWidth)
          expect(layout.cardsFit, `${edition}/${language}/${width}: property card overflow`).toBe(true)
          expect(layout.buttonsFit, `${edition}/${language}/${width}: clipped action button`).toBe(true)
          expect(layout.touchButtonsMeetMinimumHeight, `${edition}/${language}/${width}: touch action button is shorter than 44px; measured heights: ${JSON.stringify(layout.touchButtonHeights)}`).toBe(true)
          expect(layout.textFitsLongestWord, `${edition}/${language}/${width}: text column is narrower than its longest word`).toBe(true)
          expect(layout.narrowActionsAreStacked, `${edition}/${language}/${width}: narrow actions are not full width`).toBe(true)

          await panel.screenshot({
            path: `artifacts/manage-properties-layout/${edition}-${language}-${width}.png`,
            animations: 'disabled',
          })
        }
      }
    }
  })
})
