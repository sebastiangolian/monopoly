import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

// Late in a game the board has to answer at a glance: how many houses stand here, whose street is it, of which colour,
// and is the whole colour in one hand. Every side of the board shows it, on every screen.

type Position = { owners: Record<number, number>; buildings: Record<number, number | 'hotel'>; mortgaged: number[] }

/** One to four houses and a hotel on all four sides, as far as the 32 houses of the bank go. */
const BUILT: Position[] = [
  { owners: { 1: 0, 3: 0, 5: 0, 6: 1, 8: 1, 9: 1, 11: 2, 12: 2, 13: 2, 14: 2, 15: 1, 16: 3, 18: 3, 19: 3, 21: 0, 23: 0, 24: 0, 25: 1, 26: 3, 27: 3, 28: 3, 29: 3, 31: 0, 34: 1, 35: 3, 37: 1, 39: 1 }, buildings: { 1: 4, 3: 'hotel', 6: 1, 8: 1, 9: 2, 11: 1, 13: 2, 14: 2, 16: 'hotel', 18: 'hotel', 19: 4, 21: 3, 23: 4, 24: 4, 26: 'hotel', 27: 'hotel', 29: 4 }, mortgaged: [15, 28, 34] },
  { owners: { 1: 2, 3: 2, 5: 3, 6: 0, 8: 0, 9: 0, 11: 1, 13: 1, 14: 1, 15: 0, 16: 0, 18: 2, 25: 3, 26: 1, 27: 1, 29: 1, 31: 2, 32: 2, 34: 2, 35: 0, 37: 3, 39: 3 }, buildings: { 6: 3, 8: 3, 9: 3, 11: 4, 13: 3, 14: 4, 31: 2, 32: 3, 34: 3, 37: 'hotel', 39: 4 }, mortgaged: [3, 5, 16, 25, 35] },
]
/** The same street free, with one owner and with another; the brown ones all in one hand. */
const OWNERS: Position = { owners: { 1: 0, 3: 0, 11: 0, 13: 1, 16: 3, 18: 1, 21: 1, 23: 3, 31: 2, 32: 0 }, buildings: {}, mortgaged: [] }

async function open(page: Page, edition: string, locale: string, position: Position) {
  await page.goto('icon.svg')
  await page.evaluate((language) => {
    localStorage.clear()
    localStorage.setItem('monopoly-language', language)
  }, locale)
  await page.goto('/')
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  for (let seat = 2; seat < 4; seat++) await page.locator('.setup__add-player').click()
  await page.locator('.setup__start').click()
  await expect(page.locator('.player-hud__card')).toHaveCount(4)
  await page.evaluate((change) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, { current: 0, phase: 'endTurn', dice: [1, 2] }, change)
    localStorage.setItem('prepared', JSON.stringify(save))
  }, position)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await expect(page.locator('.board .space__ownership')).toHaveCount(Object.keys(position.owners).length)
  // Letters as wide as those of an Android phone: distances of a pixel depend on the font. The wide one of CI has phone-board-names.pw.ts.
  await page.addStyleTag({ content: `* { font-family: Roboto, Arial, 'Liberation Sans', sans-serif !important; }` })
}

/** What each owned space shows, in CSS pixels, and the contrast of its texts. */
const readSpaces = (page: Page) => page.evaluate(() => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const luminance = (colour: string) => {
    canvas.fillStyle = colour
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b] = Array.from(canvas.getImageData(0, 0, 1, 1).data).map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (first: string, second: string) => {
    const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
    return Math.round((light + 0.05) / (dark + 0.05) * 10) / 10
  }
  const round = (value: number) => Math.round(value * 10) / 10
  const box = (element: Element) => element.getBoundingClientRect()
  const inside = (inner: DOMRect, outer: DOMRect) => round(Math.min(inner.left - outer.left, outer.right - inner.right, inner.top - outer.top, outer.bottom - inner.bottom))
  /** The free pixels between two boxes; negative when they overlap. */
  const between = (a: DOMRect, b: DOMRect) => round(Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom))
  /** The letters without the empty part of their lines above and below them. */
  const textBox = (element: Element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const [{ x, y, width, height }, style] = [range.getBoundingClientRect(), getComputedStyle(element)]
    const empty = parseFloat(style.fontSize) * 0.1
    return style.writingMode === 'horizontal-tb' ? new DOMRect(x, y + empty, width, height - 2 * empty) : new DOMRect(x + empty, y, width - 2 * empty, height)
  }
  return Array.from(document.querySelectorAll('.board > .space')).flatMap((space, index) => {
    const tag = space.querySelector('.space__ownership')
    if (!tag) return []
    const name = Array.from(space.querySelectorAll('.space__name > *')).find((text) => text.getClientRects().length > 0)!
    const band = space.querySelector('.space__band')
    const buildings = space.querySelector('.space__buildings')
    const drawn = buildings ? Array.from(buildings.querySelectorAll('.building')).filter((building) => building.getClientRects().length > 0).map(box) : []
    const number = buildings ? getComputedStyle(buildings, '::after') : null
    const written = number && !['none', 'normal'].includes(number.content) ? Number(number.content.replaceAll('"', '')) : null
    const style = getComputedStyle(space)
    const background = style.backgroundImage.includes('repeating') ? '#e2e2e2' : style.backgroundColor
    const initials = tag.querySelector('.space__ownership-initials')!
    return [{
      index,
      side: space.getAttribute('data-side'),
      name: name.textContent,
      background,
      star: band ? getComputedStyle(band, '::after').content === '""' : false,
      houses: written ?? drawn.length,
      numberSize: written === null ? null : parseFloat(number!.fontSize),
      smallest: drawn.length ? round(Math.min(...drawn.flatMap(({ width, height }) => [width, height]))) : null,
      insideBand: drawn.length ? Math.min(...drawn.map((building) => inside(building, box(band!)))) : null,
      apart: drawn.length > 1 ? Math.min(...drawn.flatMap((first, at) => drawn.slice(at + 1).map((second) => between(first, second)))) : null,
      nameInside: inside(textBox(name), box(space)),
      nameToBand: band ? between(textBox(name), box(band)) : null,
      nameToTag: between(textBox(name), box(tag)),
      initialsInside: inside(textBox(initials), box(tag)),
      nameContrast: contrast(getComputedStyle(name).color, background),
      tagContrast: contrast(getComputedStyle(initials).color, getComputedStyle(tag).backgroundColor),
    }]
  })
})

const screens = [
  // A Pixel in Chrome with the address bar and without it, as an installed app and with large text.
  [412, 783, 16, 'en', 'light'], [412, 839, 16, 'en', 'light'], [412, 867, 16, 'pl', 'dark'], [412, 783, 24, 'es', 'light'],
  [360, 640, 16, 'pl', 'light'], [320, 568, 16, 'en', 'light'], [280, 653, 16, 'es', 'light'],
  [844, 390, 16, 'en', 'dark'], [915, 412, 16, 'es', 'light'], [768, 1024, 16, 'pl', 'light'], [1280, 800, 16, 'en', 'light'],
] as const

for (const [width, height, textSize, locale, colorScheme] of screens) {
  test.describe(`${width}x${height} ${textSize} ${locale} ${colorScheme}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme })
    test('houses can be counted, and names keep clear of the colour and of the owner', async ({ page }) => {
      test.setTimeout(60_000)
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      for (const edition of ['usa', 'europe', 'poland', 'spain']) for (const [at, position] of BUILT.entries()) {
        await open(page, edition, locale, position)
        const spaces = await readSpaces(page)
        const label = `${edition} ${at}`
        const built = spaces.filter(({ index }) => index in position.buildings)
        expect(Object.fromEntries(built.map(({ index, houses }) => [index, houses])), `${label}: the houses that are seen`)
          .toEqual(Object.fromEntries(Object.entries(position.buildings).map(([index, houses]) => [index, houses === 'hotel' ? 1 : houses])))
        const poor = built.filter(({ smallest, insideBand, apart, numberSize }) => smallest! < 8.5 || insideBand! < 0 || (apart ?? 1) < 0.5 || (numberSize ?? 9) < 8.5)
        expect.soft(poor, `${label}: houses under 8.5 px, outside their band or run together ${JSON.stringify(poor)}`).toEqual([])
        const touching = spaces.filter(({ nameInside, nameToBand, nameToTag, initialsInside }) => nameInside < 0 || (nameToBand ?? 1) < 1 || nameToTag < 1 || initialsInside < 0)
        expect.soft(touching, `${label}: names that touch the band, the tag or the border ${JSON.stringify(touching)}`).toEqual([])
        const pale = spaces.filter(({ nameContrast, tagContrast }) => nameContrast < 4.5 || tagContrast < 4.5)
        expect.soft(pale, `${label}: texts under 4.5:1 ${JSON.stringify(pale)}`).toEqual([])
      }
    })
  })
}

test.describe('whose and of which colour', () => {
  test.use({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true })
  test('a space never takes the colour of its owner; a whole colour lights up in its own and has a star', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, 'usa', 'en', OWNERS)
    const spaces = await readSpaces(page)
    const free = await page.locator('.board > .space').nth(26).evaluate((space) => getComputedStyle(space).backgroundColor)
    const single = spaces.filter(({ index }) => index > 3)
    expect(new Set(single.map(({ background }) => background)), 'owned by four players').toEqual(new Set([free]))
    expect(single.filter(({ star }) => star)).toEqual([])
    const whole = spaces.filter(({ index }) => index <= 3)
    expect(whole.map(({ star }) => star)).toEqual([true, true])
    expect(whole.map(({ background }) => background)).not.toContain(free)
    // With another owner it looks the same but for the tag.
    await open(page, 'usa', 'en', { ...OWNERS, owners: { ...OWNERS.owners, 1: 3, 3: 3 } })
    expect((await readSpaces(page)).slice(0, 2).map(({ background }) => background)).toEqual(whole.map(({ background }) => background))
  })
})
