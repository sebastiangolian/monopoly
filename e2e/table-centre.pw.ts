import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The middle of the board: the news has a place of its own that can be read, clear of the pieces, and nothing lies on anything else.

const NEWS = '.phone-status__event, .phone-status__recap'

/** What lies on each other or outside the table, in words with the measured pixels. */
const overlaps = (page: Page) => page.locator('.phone-status').evaluate((table, news) => {
  const centre = document.querySelector('.board__center')!.getBoundingClientRect()
  const parts = ['.phone-status__head', '.phone-space-card', '.phone-status__roll', '.card-pile', news]
    .flatMap((selector) => Array.from(table.querySelectorAll(selector), (part) => ({ selector, box: part.getBoundingClientRect() })))
    .filter(({ box }) => box.width > 0)
  return [
    ...parts.filter(({ box }) => box.bottom > centre.bottom + 1 || box.top < centre.top - 1 || box.left < centre.left - 1 || box.right > centre.right + 1).map(({ selector }) => `${selector} leaves the table`),
    ...parts.flatMap((a, index) => parts.slice(index + 1).flatMap((b) => {
      const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
      const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
      return across > 1 && down > 1 ? [`${a.selector} over ${b.selector}: ${across.toFixed(1)}x${down.toFixed(1)}px`] : []
    })),
  ]
}, NEWS)

/** Pieces beside the lower row, with their rings, that touch the news. */
const piecesOnNews = (page: Page) => page.locator(NEWS).evaluate((news) => {
  const box = news.getBoundingClientRect()
  return Array.from(document.querySelectorAll('.space--bottom .token')).flatMap((piece) => {
    const ring = piece.classList.contains('is-active') ? 4 : 1
    const { left, right, top } = piece.getBoundingClientRect()
    const covered = box.bottom - (top - ring)
    return covered > 0 && right + ring > box.left && left - ring < box.right ? [`a piece covers ${covered.toFixed(1)}px of the news`] : []
  })
})

/** The size of the words, their contrast with the paper under them, and what is cut. */
const reading = (page: Page) => page.locator(NEWS).evaluate((news) => {
  const channels = (colour: string) => (colour.match(/[\d.]+/g) ?? []).map(Number)
  const light = ([r, g, b]: number[]) => [r, g, b].map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
  const style = getComputedStyle(news)
  const paper = channels(style.backgroundColor)
  const [high, low] = [light(channels(style.color)), light(paper)].sort((a, b) => b - a)
  return { size: parseFloat(style.fontSize), ownPaper: paper.length === 3, contrast: (high + 0.05) / (low + 0.05), cut: news.scrollHeight - news.clientHeight }
})

/** Six players in the middle of a game: on the spaces of the lower row, all on one of them, or at the start of a turn with a recap. */
async function open(page: Page, started: string, state: 'row' | 'one space' | 'recap') {
  await page.goto('icon.svg')
  await page.evaluate(([raw, state]) => {
    const save = JSON.parse(raw)
    const { events, players } = save.game
    const add = (event: object) => events.push({ id: events.length + 1, turn: 1, ...event })
    const won = (bidderId: number) => add({ type: 'auction', action: 'won', actorId: bidderId, bidderId, propertyIndex: 34, amount: 1240 })
    players.forEach((player: { position: number }, index: number) => { player.position = state === 'one space' ? 5 : [5, 7, 4, 6, 3, 8][index] })
    if (state === 'recap') {
      add({ type: 'turnEnded', actorId: 0, nextPlayerId: 1, phase: 'roll' })
      for (let id = 1; id < 6; id++) {
        won(id)
        add({ type: 'turnEnded', actorId: id, nextPlayerId: (id + 1) % 6, phase: 'roll' })
      }
    } else won(1)
    Object.assign(save.game, { current: 0, owners: { 5: 1 }, timeLimit: 60, ...(state === 'recap' ? { phase: 'roll', dice: null } : { phase: 'endTurn', dice: [1, 4] }) })
    localStorage.setItem('monopoly.game.save', JSON.stringify(save))
  }, [started, state] as const)
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await expect(page.locator(NEWS)).toBeVisible()
}

for (const [width, height, locale, scheme] of [
  [412, 783, 'pl', 'light'], [412, 839, 'en', 'dark'], [412, 867, 'es', 'light'], [360, 640, 'pl', 'dark'], [320, 568, 'en', 'light'], [280, 653, 'es', 'light'],
  [863, 304, 'pl', 'light'], [844, 390, 'es', 'dark'], [915, 412, 'en', 'light'], [768, 1024, 'pl', 'light'], [1280, 800, 'es', 'dark'],
] as const) {
  for (const textSize of [16, 24]) {
    test.describe(`${width}x${height} ${locale} ${scheme}, text of ${textSize}px`, () => {
      test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
      test('the news can be read and nothing on the table overlaps', async ({ page, browserName }) => {
        test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
        if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
        await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        for (let player = 2; player < 6; player++) await page.locator('.setup__add-player').click()
        await page.locator('.setup__start').click()
        const started = await page.evaluate(() => localStorage.getItem('monopoly.game.save')!)
        for (const state of ['row', 'one space', 'recap'] as const) {
          await open(page, started, state)
          await page.screenshot({ path: `test-results/table-centre-${width}x${height}-${textSize}-${state.replace(' ', '-')}.png` })
          expect(await overlaps(page), state).toEqual([])
          expect(await piecesOnNews(page), state).toEqual([])
          const { size, ownPaper, contrast, cut } = await reading(page)
          expect(size, `${state}: the size of the news`).toBeGreaterThanOrEqual(12)
          expect(ownPaper, `${state}: the news lies on paper of its own`).toBe(true)
          expect(contrast, `${state}: the contrast of the news`).toBeGreaterThanOrEqual(4.5)
          if (textSize === 16) expect(cut, `${state}: pixels of the news that are cut`).toBeLessThanOrEqual(1)
        }
      })
    })
  }
}

// Enlarged text used to push the piles away and leave the lower half of the table empty.
test.describe('the card piles on a Pixel', () => {
  test.use({ viewport: { width: 412, height: 783 }, hasTouch: true, isMobile: true })
  test('stay with the text at 150%', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
    await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
    await page.goto('/')
    await page.locator('.setup__start').click()
    await expect(page.locator('.card-pile').filter({ visible: true })).toHaveCount(2)
    expect(await overlaps(page)).toEqual([])
  })
})
