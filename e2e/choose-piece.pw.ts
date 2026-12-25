import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { pieceTexts } from '../src/i18n/pieces'
import { interpolate } from '../src/i18n/ui'

/** A name of one word takes one line, and nothing sticks out of its button. */
async function wholeWords(page: Page) {
  expect(await page.locator('.piece-choice__list button').evaluateAll((buttons) => buttons.filter((button) => {
    const name = button.lastElementChild as HTMLElement
    const lines = name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).fontSize)
    return button.scrollWidth > button.clientWidth + 1 || lines > 2 * name.textContent!.split(' ').length
  }).map((button) => button.textContent))).toEqual([])
}

/** Texts and controls that stick out of what holds them, or of the window. */
async function cut(page: Page, within: string) {
  return page.locator(within).evaluate((root) => {
    const edge = root.getBoundingClientRect().right
    return Array.from(root.querySelectorAll<HTMLElement>('button:not(.setup__piece), .setup__segmented, .setup__segmented label, .setup__edition, .setup__edition strong'))
      .filter((element) => element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).display !== 'inline' || element.getBoundingClientRect().right > Math.min(edge, element.parentElement!.getBoundingClientRect().right) + 1)
      .map((element) => element.textContent)
  })
}

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      const phone = viewport.width < 1100
      test.use({ viewport, hasTouch: phone, isMobile: phone })

      test('players choose their pieces and find them on the board', async ({ game, page }) => {
        void game
        const t = pieceTexts[locale]
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        const pieceOf = (seat: number, piece: number) => page.getByRole('button', { name: interpolate(t.button, { number: seat + 1, piece: t.names[piece] }) })
        const figure = (selector: string) => page.locator(`${selector} .token-figure path`).evaluateAll((paths) => paths.map((path) => path.getAttribute('d')))
        const first = pieceOf(0, 0)
        expect((await first.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        const [car, boat] = await figure('.setup__piece')

        // The duck is free; the choice returns to the button that opened it.
        await first.click()
        const dialog = page.getByRole('dialog', { name: t.title })
        await expect(dialog.getByRole('button', { name: t.names[0], exact: true })).toHaveAttribute('aria-pressed', 'true')
        for (const choice of await dialog.locator('.piece-choice__list button').all()) {
          const box = (await choice.boundingBox())!
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
        }
        await wholeWords(page)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.piece-choice'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/choose-piece-${viewport.width}-${locale}.png` })
        await dialog.getByRole('button', { name: t.names[5], exact: true }).click()
        await expect(dialog).toHaveCount(0)
        await expect(pieceOf(0, 5)).toBeFocused()

        // The second player takes the duck and leaves the boat to the first one.
        await pieceOf(1, 1).click()
        await dialog.locator('.piece-choice__list button').nth(5).click()
        await expect(pieceOf(0, 1)).toBeVisible()
        await expect(pieceOf(1, 5)).toBeVisible()
        await page.screenshot({ path: `test-results/choose-piece-setup-${viewport.width}-${locale}.png` })

        await page.locator('.setup__start').click()
        await expect(page.locator('.board')).toBeVisible()
        const onBoard = await figure('.board .token__shape')
        expect(onBoard).toHaveLength(2)
        expect(onBoard[0]).toBe(boat)
        expect([car, boat]).not.toContain(onBoard[1])

        // The pieces come back with the saved game and in the next new game.
        await page.reload()
        expect(await figure('.saved-game')).toEqual(onBoard)
        await page.locator('.saved-game ~ button').last().click()
        await expect(pieceOf(0, 1)).toBeVisible()
        await expect(pieceOf(1, 5)).toBeVisible()
      })
    })
  }
}

for (const width of [280, 360, 412]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`enlarged text ${width} ${locale}`, () => {
      test.use({ viewport: { width, height: 740 }, hasTouch: true, isMobile: true })

      test('the names of the pieces stay whole', async ({ game, page }) => {
        void game
        await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('.setup__piece').first().click()
        await wholeWords(page)
        expect(await cut(page, '.piece-choice')).toEqual([])
        await page.screenshot({ path: `test-results/choose-piece-large-${width}-${locale}.png` })
        await page.locator('.piece-choice__list button').last().click()
        await expect(page.locator('.piece-choice')).toHaveCount(0)
        expect(await cut(page, 'form.setup')).toEqual([])
        await page.screenshot({ path: `test-results/choose-piece-large-setup-${width}-${locale}.png` })
      })
    })
  }
}
