import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

// The smallest letters of the game are on the board. On a phone every name, price, tag and mark is large enough
// to be read, whatever stands on the space, and none of them is cut.

const GROUPS = [[1, 3], [6, 8, 9], [11, 13, 14], [16, 18, 19], [21, 23, 24], [26, 27, 29], [31, 32, 34], [37, 39]]
const OTHERS = [5, 12, 15, 25, 28, 35]
const ALL = [...GROUPS.flat(), ...OTHERS]
const each = <Value>(spaces: number[], value: (index: number) => Value) => Object.fromEntries(spaces.map((space, index) => [space, value(index)]))
const COLOURS = Object.fromEntries([...GROUPS.flatMap((group, owner) => group.map((space) => [space, owner % 4])), ...OTHERS.map((space, index) => [space, index % 4])])
const STATES = {
  free: {},
  mortgaged: { owners: each(ALL, (index) => index % 4), mortgaged: ALL },
  'houses and hotels': { owners: COLOURS, buildings: { ...each(GROUPS.slice(0, 2).flat(), () => 4), ...each(GROUPS.slice(2, 4).flat(), () => 'hotel') } },
  'hotels and houses': { owners: COLOURS, buildings: { ...each(GROUPS.slice(4, 6).flat(), () => 4), ...each(GROUPS.slice(6).flat(), () => 'hotel') } },
}

/** Names of the full length that a player may choose. */
const OWN = ['Bielsko-Biała', 'Skarżysko-Kamienna', 'Krakowskie Przedm.', 'Golędzinów-Północ', 'Konstantynopolitańcz', 'Kino / Teatr', 'Wawrzyszewska MAMMA']
const OWN_BOARD = `own:usa:${JSON.stringify(['Own', ...ALL.map((_, index) => `${OWN[index % 7].slice(0, 19)}${['', 1, 2, 3][Math.floor(index / 7)]}`)])}`

// Without this, Chrome on Linux makes every letter a whole number of pixels wide: up to a tenth wider at this size.
// Phones do not, and the game takes the size of a name from its width.
test.use({ launchOptions: { args: ['--font-render-hinting=none'] } })

/** Letters as wide as those of Roboto, the font of Android: Arial and Liberation Sans are a little wider. */
async function useAndroidLetters(page: Page) {
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.head) return
      observer.disconnect()
      const style = document.createElement('style')
      style.textContent = `
        @font-face { font-family: 'Phone letters'; font-weight: 100 500; size-adjust: 97%; src: local('Arial'), local('Liberation Sans'); }
        @font-face { font-family: 'Phone letters'; font-weight: 501 900; size-adjust: 95%; src: local('Arial Bold'), local('Liberation Sans Bold'); }
        :is(#any, *) { font-family: 'Phone letters', sans-serif !important; }`
      document.head.append(style)
    }).observe(document, { childList: true, subtree: true })
  })
}

async function open(page: Page, edition: string, locale: string, state: object) {
  await page.goto('icon.svg')
  await page.evaluate((language) => {
    localStorage.clear()
    localStorage.setItem('monopoly-language', language)
  }, locale)
  await page.goto('/')
  for (let seat = 2; seat < 4; seat++) await page.locator('.setup__add-player').click()
  await page.locator('.setup__start').click()
  await expect(page.locator('.player-hud__card')).toHaveCount(4)
  await page.evaluate(([editionId, change]) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, { current: 0, phase: 'endTurn', dice: [1, 2], editionId }, change)
    localStorage.setItem('prepared', JSON.stringify(save))
  }, [edition, state] as const)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await expect(page.locator('.board > .space')).toHaveCount(40)
}

/** The size of every text of the board in CSS pixels, and how far it is outside its space or under something else. */
const readTexts = (page: Page) => page.evaluate(() => {
  const round = (value: number) => Math.round(value * 10) / 10
  const visible = (element: Element) => element.getClientRects().length > 0
  /** The letters without the empty part of their lines above and below them. */
  const textBox = (element: Element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const [{ x, y, width, height }, style] = [range.getBoundingClientRect(), getComputedStyle(element)]
    const empty = parseFloat(style.fontSize) * 0.13
    return style.writingMode === 'horizontal-tb' ? new DOMRect(x, y + empty, width, height - 2 * empty) : new DOMRect(x + empty, y, width - 2 * empty, height)
  }
  const overlap = (a: DOMRect, b: DOMRect) => Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  return Array.from(document.querySelectorAll('.board > .space')).flatMap((space, index) => {
    const box = space.getBoundingClientRect()
    const parts = (selector: string) => Array.from(space.querySelectorAll(selector)).filter(visible)
    const texts = [...parts('.space__name > *'), ...parts('.space__note'), ...parts('.space__ownership-initials'), ...parts('.space__mortgage')]
    return texts.map((text) => {
      const own = textBox(text)
      const others = [...parts('.space__band, .space__buildings, .space__ownership, .space__mortgage').map((part) => part.getBoundingClientRect()), ...texts.map(textBox)]
        .filter((_, other) => { const part = [...parts('.space__band, .space__buildings, .space__ownership, .space__mortgage'), ...texts][other]; return part !== text && !part.contains(text) && !(text.matches('.space__mortgage') && !part.matches('.space__name > *, .space__note, .space__ownership-initials')) })
      const style = getComputedStyle(text)
      return {
        index,
        kind: text.closest('.space__name') ? 'name' : text.className.replace('space__', ''),
        text: text.textContent!.replaceAll('\u00ad', '|'),
        size: round(parseFloat(style.fontSize)),
        outside: round(Math.max(box.left - own.left, own.right - box.right, box.top - own.top, own.bottom - box.bottom)),
        covered: round(Math.max(0, ...others.map((other) => overlap(own, other)))),
        broken: Array.from(text.querySelectorAll('.space__word')).some((word) => (style.writingMode === 'horizontal-tb' ? word.getBoundingClientRect().height : word.getBoundingClientRect().width) > 1.6 * parseFloat(style.fontSize)),
      }
    })
  })
})

const EDITIONS = [['usa', 'en'], ['europe', 'es'], ['poland', 'pl'], ['spain', 'es']] as const
// The smallest names, and the smallest prices, tags and marks; names that a player made up have up to twenty letters.
const screens = [
  // A Pixel in Chrome with the address bar and without it, as an installed app and with large text.
  { width: 412, height: 783, names: 10.4, others: 10, own: 7.8 },
  { width: 412, height: 839, names: 10.4, others: 10, own: 7.8 },
  { width: 412, height: 867, names: 10.4, others: 10, own: 7.8 },
  { width: 412, height: 783, textSize: 24, names: 9.8, others: 10, own: 7.4 },
  // On its side, with the address bar and without it.
  { width: 863, height: 304, names: 8.8, others: 9, own: 6 },
  { width: 863, height: 360, names: 8.9, others: 10, own: 7 },
  // Smaller phones: their spaces have no room for larger letters.
  { width: 360, height: 640, names: 8.9, others: 8.8, own: 6.5 },
  { width: 320, height: 568, names: 6.7, others: 7.8, own: 5 },
  { width: 280, height: 653, names: 7, others: 6.8, own: 5 },
]

for (const { width, height, textSize = 16, names, others, own } of screens) {
  test.describe(`${width}x${height} ${textSize}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })
    test('every text of the board can be read and is whole', async ({ page }) => {
      test.setTimeout(90_000)
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await useAndroidLetters(page)
      for (const [edition, locale] of [...EDITIONS, [OWN_BOARD, 'en']] as const) for (const [state, change] of Object.entries(STATES)) {
        await open(page, edition, locale, change)
        const texts = await readTexts(page)
        const label = `${edition.slice(0, 7)} ${state}`
        const smallest = (kind: string) => kind !== 'name' ? others : edition === OWN_BOARD ? own : names
        const small = texts.filter(({ kind, size }) => size < smallest(kind))
        expect.soft(small, `${label}: names under ${smallest('name')} px or other texts under ${others} px ${JSON.stringify(small)}`).toEqual([])
        const cut = texts.filter(({ outside, covered }) => outside > 0 || covered > 1)
        expect.soft(cut, `${label}: outside their space or covered ${JSON.stringify(cut)}`).toEqual([])
      }
    })
  })
}

test.describe('where there is room', () => {
  test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true })
  test('no word is broken and no name is shortened', async ({ page }) => {
    await useAndroidLetters(page)
    for (const [edition, locale] of EDITIONS) for (const state of [STATES.free, STATES['hotels and houses']]) {
      await open(page, edition, locale, state)
      const shown = (await readTexts(page)).filter(({ kind }) => kind === 'name')
      expect(shown.filter(({ broken }) => broken), edition).toEqual([])
      if (edition === 'poland') expect(shown.map(({ text }) => text)).toEqual(expect.arrayContaining(['Gorzów Wielkopolski', 'Dworzec Południowy']))
    }
  })
})

test('a phone breaks a word only when the whole name would be too small', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 783 })
  await useAndroidLetters(page)
  await open(page, 'usa', 'en', {})
  const shown = (await readTexts(page)).filter(({ kind }) => kind === 'name')
  expect(shown.filter(({ broken }) => broken).map(({ text }) => text)).toEqual(['Mediter|ranean', 'Pennsyl|vania'])
  // The short names are for the eye only.
  await expect(page.getByRole('group', { name: /St\. Charles Place/ })).toHaveCount(1)
})
