import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// At the start of a person's turn the table tells what the others did since that person's last turn.

/** Parts of the table that lie on each other or outside it. */
const tableProblems = (page: Page) => page.locator('.phone-status').evaluate((table) => {
  const centre = document.querySelector('.board__center')!.getBoundingClientRect()
  const parts = ['.phone-status__head', '.phone-space-card', '.phone-status__roll', '.card-pile', '.phone-status__recap']
    .flatMap((selector) => Array.from(table.querySelectorAll(selector), (part) => ({ selector, box: part.getBoundingClientRect() })))
    .filter(({ box }) => box.width > 0)
  const card = table.querySelector('.phone-space-card')!
  return [
    ...parts.filter(({ box }) => box.bottom > centre.bottom + 1 || box.left < centre.left - 1 || box.right > centre.right + 1).map(({ selector }) => `${selector} leaves the table`),
    ...parts.flatMap((a, index) => parts.slice(index + 1)
      .filter((b) => Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1)
      .map((b) => `${a.selector} over ${b.selector}`)),
    ...(card.scrollHeight > card.clientHeight + 1 ? [`the space card is cut: ${card.clientHeight} of ${card.scrollHeight}`] : []),
  ]
})

const owners = { 6: 1, 8: 1, 9: 1, 11: 2, 13: 2, 14: 2, 25: 1 }

for (const viewport of [{ width: 360, height: 560 }, { width: 390, height: 740 }, { width: 430, height: 932 }, { width: 640, height: 360 }, { width: 844, height: 390 }]) {
  for (const language of ['en', 'pl', 'es']) {
    test.describe(`${viewport.width}x${viewport.height} ${language}`, () => {
      // Bob pays rent to Cara, Cara pays rent to Bob and Dan pays Income Tax; then it is Ann's turn again.
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: owners, playerPositions: [6, 7, 5, 0], dice: [1, 3, 1, 3, 1, 3, 1, 3] } })

      test('three turns are three lines that cover nothing', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(language)
        for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
        for (const [index, name] of ['Ann', 'Bob', 'Cara', 'Dan'].entries()) await page.locator('.setup__player-name').nth(index).fill(name)
        await page.locator('.setup__start').tap()
        await expect(page.locator('.phone-status__recap')).toHaveCount(0)
        const act = page.locator('.mobile-action-bar__actions > button').first()
        for (let player = 0; player < 4; player++) {
          await act.tap()
          await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
          await act.tap()
        }

        const lines = page.locator('.phone-status__recap > li')
        await expect(lines).toHaveCount(3)
        await expect(lines.locator('.phone-status__token')).toHaveCount(3)
        await expect(lines.nth(0)).toContainText('Bob')
        await expect(lines.nth(0)).toContainText('Cara')
        await expect(lines.nth(2)).toContainText('$200')
        expect(await tableProblems(page)).toEqual([])

        await act.tap()
        await expect(page.locator('.phone-status__recap')).toHaveCount(0)
      })
    })
  }
}

for (const [width, height, lines] of [[360, 560, 3], [390, 664, 3], [412, 700, 3], [390, 740, 3], [390, 844, 5], [412, 915, 5], [844, 390, 3], [768, 1024, 5], [1280, 800, 5]] as const) {
  test.describe(`six players ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, e2eConfig: { propertyOwners: { ...owners, 5: 1 }, playerPositions: [1, 7, 5, 0, 0, 0], dice: [1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3] } })
    test(`${lines} turns of the others are told`, async ({ game, page }) => {
      void game
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript(() => localStorage.setItem('monopoly-language', 'pl'))
      await page.goto('/')
      for (let player = 2; player < 6; player++) await page.locator('.setup__add-player').tap()
      await page.locator('.setup__start').tap()
      const act = page.locator('.mobile-action-bar__actions > button').first()
      for (let player = 0; player < 6; player++) {
        await act.tap()
        await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
        await act.tap()
      }
      // Screen readers have all of them everywhere.
      const recap = page.locator('.phone-status__recap > li')
      await expect(recap).toHaveCount(5)
      expect(await recap.evaluateAll((all) => all.filter((line) => line.getBoundingClientRect().height > 5).length)).toBe(lines)
      await page.waitForTimeout(300)
      await page.screenshot({ path: `test-results/recap-six-${width}-${height}.png` })
      // The player stands on somebody's railroad: its whole card stays, with the owner and the rent.
      expect(await tableProblems(page)).toEqual([])
    })
  })
}
