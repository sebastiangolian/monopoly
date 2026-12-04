import { test, expect } from './fixtures'

const viewports = [
  { name: '320', width: 320, height: 800, touch: true },
  { name: '420', width: 420, height: 900, touch: true },
  { name: '600', width: 600, height: 900, touch: true },
  { name: 'desktop', width: 1440, height: 900, touch: false },
] as const

const states = [
  { name: 'plain-street', property: 'Mediterranean Avenue', type: 'property' },
  { name: 'developed-street', property: 'Mediterranean Avenue', type: 'property' },
  { name: 'mortgaged-property', property: 'Mediterranean Avenue', type: 'property' },
  { name: 'railroad', property: 'Reading Railroad', type: 'railroad' },
] as const

for (const viewport of viewports) {
  test.describe(`Stage 44 property cards at ${viewport.name}px`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: viewport.touch,
      e2eConfig: { propertyOwners: { 1: 0, 3: 0, 5: 0 } },
    })

    for (const state of states) {
      test(`renders ${state.name} without clipping`, async ({ game, page }, testInfo) => {
      await game.startGame()
      await page.getByRole('tab', { name: 'Properties', exact: true }).click()

      const panel = page.locator('.panel__properties')
      await expect(panel).toBeVisible()
      const card = panel.locator('.property-card').filter({ hasText: state.property })
      await expect(card).toHaveCount(1)
      await expect(card).toBeVisible()

      if (state.name === 'developed-street') {
        const buildHouse = card.getByRole('button', { name: /Build house/i })
        await expect(buildHouse).toBeVisible()
        await expect(buildHouse).toBeEnabled()
        await buildHouse.click()
        await expect(card.locator('.property-card__status')).toContainText('1')
      }

      if (state.name === 'mortgaged-property') {
        await card.getByRole('button', { name: 'Mortgage', exact: true }).click()
        await expect(card.locator('.property-card__status')).toContainText(/Mortgaged/i)
      }

      if (state.name === 'railroad') {
        await expect(card).toHaveAttribute('data-property-type', 'railroad')
      }

      const geometry = await page.evaluate((cardElement) => {
        const section = document.querySelector<HTMLElement>('.panel__properties')!
        const element = cardElement as HTMLElement
        const rect = element.getBoundingClientRect()
        const panelRect = section.getBoundingClientRect()
        const text = Array.from(element.querySelectorAll<HTMLElement>(
          '.property-card__name, .property-card__status, .property-card__details dt, .property-card__details dd',
        )).map((node) => {
          const style = getComputedStyle(node)
          const box = node.getBoundingClientRect()
          return {
            text: node.textContent?.trim() ?? '',
            right: box.right,
            scrollRight: node.scrollWidth,
            clientWidth: node.clientWidth,
            overflowWrap: style.overflowWrap,
            wordBreak: style.wordBreak,
            hyphens: style.hyphens,
          }
        })
        return {
          card: { left: rect.left, right: rect.right, width: rect.width },
          panel: { left: panelRect.left, right: panelRect.right, width: panelRect.width },
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: document.documentElement.clientWidth,
          text,
          buttons: Array.from(element.querySelectorAll('button')).map((button) => {
            const box = button.getBoundingClientRect()
            return { visible: box.width > 0 && box.height > 0, height: box.height, right: box.right }
          }),
        }
      }, await card.elementHandle())

      expect(geometry.card.width).toBeGreaterThan(0)
      expect(geometry.card.left).toBeGreaterThanOrEqual(geometry.panel.left - 1)
      expect(geometry.card.right).toBeLessThanOrEqual(geometry.panel.right + 1)
      expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewportWidth)
      for (const text of geometry.text) {
        expect(text.right, text.text).toBeLessThanOrEqual(geometry.card.right + 1)
        expect(text.scrollRight, text.text).toBeLessThanOrEqual(text.clientWidth + 1)
        expect(text.overflowWrap, text.text).toBe('normal')
        expect(text.wordBreak, text.text).toBe('normal')
      }
      expect(geometry.buttons.length).toBeGreaterThan(0)
      for (const button of geometry.buttons) {
        expect(button.visible).toBe(true)
        expect(button.right).toBeLessThanOrEqual(geometry.card.right + 1)
        if (viewport.touch) expect(button.height).toBeGreaterThanOrEqual(44)
      }

      await page.screenshot({
        path: testInfo.outputPath(`stage-44-${viewport.name}-${state.name}.png`),
        fullPage: true,
      })
      })
    }
  })
}
