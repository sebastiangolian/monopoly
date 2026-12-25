import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

// Enlarged text on narrow phones: no amount breaks inside its number or leaves its place.

const names = ['Aleksandra', 'Maksymilian', 'Bartholomew', 'Esperanza']

async function start(page: Page, textSize: number) {
  await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
  await page.goto('/')
  await page.locator('input[name="board-edition"][value="poland"]').evaluate((input: HTMLInputElement) => input.click())
  for (let count = 2; count < 4; count++) await page.locator('.setup__add-player').evaluate((button: HTMLElement) => button.click())
  for (const [seat, name] of names.entries()) await page.locator('.setup__player-name').nth(seat).fill(name)
  await page.locator('.setup__start').tap()
}

/** Amounts in more than one line, wider than their box or too small to read. */
const broken = (page: Page, selector: string, box: string) => page.locator(selector).evaluateAll((elements, boxSelector) => elements.map((element) => {
  const range = document.createRange()
  range.selectNodeContents(element)
  const text = range.getBoundingClientRect()
  const around = element.closest(boxSelector as string)!.getBoundingClientRect()
  return {
    text: element.textContent,
    lines: new Set(Array.from(range.getClientRects()).map((rect) => Math.round(rect.top))).size,
    outside: Math.round(Math.max(around.left - text.left, text.right - around.right)),
    size: Math.round(parseFloat(getComputedStyle(element).fontSize) * 10) / 10,
  }
}).filter(({ lines, outside, size }) => lines !== 1 || outside > 0 || size < 8), box)

for (const [width, height, textSize] of [[280, 653, 16], [280, 653, 24], [320, 640, 24], [360, 740, 24], [390, 740, 24]] as const) {
  test.describe(`${width}x${height} ${textSize}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    test.describe('a debt', () => {
      test.use({ e2eConfig: { dice: [1, 2], playerPositions: [36, 0, 0, 0], propertyOwners: { 37: 1, 39: 1 }, buildings: { 37: 'hotel', 39: 'hotel' }, playerCash: [500, 13400, 15000, 1500] } })
      test('stands in one line in its arrow', async ({ game, page }) => {
        void game
        await start(page, textSize)
        await page.locator('.mobile-action-bar__actions > button').first().tap()
        await expect(page.locator('.panel__debt .money-transfer__amount')).toBeVisible()
        await page.screenshot({ path: `test-results/amount-debt-${width}-${textSize}.png` })
        expect(await broken(page, '.panel__debt .money-transfer__amount', '.money-transfer__amount')).toEqual([])
        // Two lines each: the role and the name below it.
        const heights = await page.locator('.panel__debt > p:not(.panel__debt-plan):visible').evaluateAll((lines) => lines.map((line) => Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).fontSize) * 10) / 10))
        expect(heights.filter((height) => height > 3.2)).toEqual([])
      })
    })

    test.describe('an auction', () => {
      test.use({ e2eConfig: { dice: [1, 2], playerPositions: [31, 0, 0, 0], propertyOwners: { 31: 1, 32: 2 }, playerCash: [12500, 13400, 15000, 1500] } })
      test('shows the cash of everyone inside their cards', async ({ game, page }) => {
        void game
        await start(page, textSize)
        await page.locator('.mobile-action-bar__actions > button').first().tap()
        await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click()
        await expect(page.locator('.panel__auction-cash').first()).toBeVisible()
        await page.screenshot({ path: `test-results/amount-auction-${width}-${textSize}.png` })
        expect(await broken(page, '.panel__auction-cash', 'li')).toEqual([])
        expect(await broken(page, '.panel__auction-raises strong', 'button')).toEqual([])
      })
    })

    test.describe('a trade', () => {
      test.use({ e2eConfig: { propertyOwners: { 1: 0, 5: 1 }, playerCash: [12500, 13400, 15000, 1500] } })
      test('shows the cash of each partner in one line', async ({ game, page }) => {
        void game
        await start(page, textSize)
        await page.locator('.mobile-action-bar__trade').tap()
        await expect(page.locator('.trade-form__partner').first()).toBeVisible()
        await page.screenshot({ path: `test-results/amount-trade-${width}-${textSize}.png` })
        expect(await broken(page, '.trade-form__partner small', '.trade-form__partner')).toEqual([])
      })
    })
  })
}

for (const [width, height, textSize] of [[390, 740, 16], [844, 390, 16], [1100, 700, 24], [1280, 800, 16]] as const) {
  test.describe(`a keyboard at ${width}x${height} ${textSize}`, () => {
    const buyable = [1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 24, 25, 26, 27, 28, 29, 31, 32, 34, 35, 37, 39]
    test.use({ viewport: { width, height }, e2eConfig: { propertyOwners: Object.fromEntries(buyable.map((space, index) => [space, index % 2])) } })

    test('every deed of a trade is in view while it has the focus', async ({ game, page }) => {
      void game
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.locator('input[name="player-controller-1"][value="computer"]').evaluate((input: HTMLInputElement) => input.click())
      await page.locator('.setup__start').click()
      await page.locator('.mobile-action-bar__trade').click()
      await expect(page.locator('.trade-form')).toBeVisible()
      const covered: string[] = []
      let deeds = 0
      for (const key of ['Tab', 'Shift+Tab']) for (let step = 0; step < 36; step++) {
        await page.keyboard.press(key)
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
        const deed = await page.evaluate(() => {
          const label = document.activeElement?.closest('.trade-form__chips label')
          if (!label) return null
          const box = label.getBoundingClientRect()
          const footer = document.querySelector('.trade-form__footer')!.getBoundingClientRect()
          return { name: label.textContent, hidden: Math.round(box.bottom - footer.top), height: Math.round(box.height) }
        })
        if (deed) deeds++
        if (deed && deed.hidden > 4) covered.push(`${key}: ${deed.name} ${deed.hidden} of ${deed.height} px`)
      }
      expect(deeds).toBeGreaterThan(30)
      expect(covered).toEqual([])
    })
  })
}
