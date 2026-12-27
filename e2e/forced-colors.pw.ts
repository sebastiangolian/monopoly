import type { Locator } from '@playwright/test'
import { test, expect } from './fixtures'

// High contrast: what is chosen and what the dice show must not depend on colours the system replaces.

const background = (element: Locator) => element.evaluate((node) => getComputedStyle(node).backgroundColor)

for (const viewport of [{ width: 390, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 3], propertyOwners: { 1: 0, 3: 0 }, buildings: { 1: 2, 3: 1 } } })

    test('choices, the dice and the player on turn can be told apart', async ({ game, page }) => {
      void game
      await page.emulateMedia({ forcedColors: 'active' })
      await page.goto('/')
      for (const group of ['.setup__segmented label', '.setup__edition .setup__edition-text']) {
        const chosen = page.locator(group.replace(/^(\S+)( label)?/, group.includes('label') ? '$1 label:has(input:checked)' : '$1:has(input:checked)')).first()
        const other = page.locator(group.replace(/^(\S+)( label)?/, group.includes('label') ? '$1 label:not(:has(input:checked))' : '$1:not(:has(input:checked))')).first()
        expect(await background(chosen), group).not.toBe(await background(other))
      }
      await page.locator('.setup__start').tap()
      const tab = page.locator('.mobile-panel-tabs button')
      expect(await background(tab.and(page.locator('[aria-selected=true]')).first())).not.toBe(await background(tab.and(page.locator('[aria-selected=false]')).first()))
      const systemColours = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.cssText = 'forced-color-adjust: none; background: Highlight; color: HighlightText'
        document.body.append(probe)
        const { backgroundColor, color } = getComputedStyle(probe)
        probe.remove()
        return { backgroundColor, color }
      })
      expect(await tab.and(page.locator('[aria-selected=true]')).first().evaluate((node) => {
        const { backgroundColor, color } = getComputedStyle(node)
        return { backgroundColor, color }
      }), 'the open tab is readable').toEqual(systemColours)
      const outline = (card: Locator) => card.evaluate((node) => getComputedStyle(node).outlineStyle)
      expect(await outline(page.locator('.player-hud__card.is-current'))).toBe('solid')
      expect(await outline(page.locator('.player-hud__card:not(.is-current)').first())).not.toBe('solid')
      const fill = (part: string) => page.locator(`.phone-status .die__face[visibility='visible'] ${part}`).first().evaluate((node) => getComputedStyle(node).fill)
      expect(await fill('.die__pip')).not.toBe(await fill('rect'))
      await page.locator('.mobile-action-bar__trade').tap()
      const partner = page.locator('.trade-form__partner:has(input:checked)').first()
      await expect(partner).toBeVisible()
      expect(await background(partner.locator('.piece')), 'the piece of the partner keeps its colour').toBe('rgb(30, 136, 229)')
      expect(await partner.evaluate((node) => {
        const { backgroundColor, color } = getComputedStyle(node)
        return { backgroundColor, color }
      }), 'the chosen partner is readable').toEqual(systemColours)
    })
  })
}
