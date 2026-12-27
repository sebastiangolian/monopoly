import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

// Where a player stands is read from the name of the space: no piece covers a name, an owner's tag or a price,
// and the names in the cards of the players are whole.

const NAMES = ['Aleksandra', 'Bartłomiej', 'Małgorzata', 'Wilhelmina Maksymili']
const OWNERS = { 1: 0, 3: 1, 5: 2, 6: 3, 8: 0, 11: 1, 12: 2, 14: 3, 16: 0, 19: 1, 21: 2, 24: 3, 25: 0, 28: 1, 31: 2, 35: 3, 37: 0, 39: 1 }

/** Opens a game with these players, after the given changes. */
async function open(page: Page, seats: number, edition: string, locale: string, players: Array<Record<string, unknown>> = []) {
  await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
  await page.goto('/')
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  for (let seat = 2; seat < seats; seat++) await page.locator('.setup__add-player').click()
  await page.locator('.setup__start').click()
  await expect(page.locator('.player-hud__card')).toHaveCount(seats)
  await page.evaluate(([owners, changes]) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, { current: 0, phase: 'endTurn', dice: [1, 2], owners })
    save.game.players.forEach((player: object, seat: number) => Object.assign(player, changes[seat]))
    localStorage.setItem('prepared', JSON.stringify(save))
  }, [OWNERS, players] as const)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await expect(page.locator('.board .token')).toHaveCount(seats)
}

/** Every text that a piece covers by more than two pixels, with one, two, four and six pieces on every space in turn. */
const coveredTexts = (page: Page) => page.evaluate(() => {
  const spaces = Array.from(document.querySelectorAll<HTMLElement>('.board > .space'))
  const visible = (element: Element) => element.getClientRects().length > 0
  const textBoxes = (element: Element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return Array.from(range.getClientRects())
  }
  // The same group of pieces is put on one space after another: forty games would take minutes.
  const group = spaces[0].querySelector('.space__tokens')!
  group.remove()
  spaces[0].classList.remove('space--active-player')
  const board = document.querySelector('.board')!.getBoundingClientRect()
  const problems: string[] = []
  for (const [index, space] of spaces.entries()) for (const count of [1, 2, 4, 6]) {
    const pieces = group.cloneNode(true) as HTMLElement
    Array.from(pieces.children).slice(count).forEach((piece) => piece.remove())
    space.append(pieces)
    space.classList.add('space--active-player')
    const label = `${index} with ${count}`
    for (const piece of pieces.children) {
      const box = piece.getBoundingClientRect()
      const ring = Math.max(...[...getComputedStyle(piece).boxShadow.matchAll(/0px 0px 0px ([\d.]+)px/g)].map(([, spread]) => Number(spread)))
      const [x, y, radius] = [box.x + box.width / 2, box.y + box.height / 2, box.width / 2 + ring]
      if (x - radius < board.left - 1 || x + radius > board.right + 1 || y - radius < board.top - 1 || y + radius > board.bottom + 1) problems.push(`${label}: outside the board`)
      for (const other of spaces) {
        const parts = [
          ...Array.from(other.querySelectorAll('.space__name > *, .space__note')).filter(visible).flatMap((text) => textBoxes(text).map((rect) => [text.textContent, rect] as const)),
          ...Array.from(other.querySelectorAll('.space__ownership')).map((tag) => [`the tag of ${spaces.indexOf(other)}`, tag.getBoundingClientRect()] as const),
        ]
        for (const [part, rect] of parts) {
          const covered = radius - Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom))
          if (covered > 2) problems.push(`${label}: ${part} by ${covered.toFixed(1)} px`)
        }
      }
    }
    // Go To Jail holds nobody for long.
    if (index % 10 === 0 && index !== 30) {
      const drawing = space.querySelector('.space__icon svg')?.getBoundingClientRect()
      if (!drawing || drawing.width < 10) problems.push(`${label}: no drawing (${drawing?.width ?? 0} px)`)
    }
    pieces.remove()
    space.classList.remove('space--active-player')
  }
  return problems
})

for (const [width, height, edition, locale, textSize] of [[412, 839, 'usa', 'en', 16], [412, 867, 'poland', 'pl', 16], [412, 839, 'spain', 'es', 24], [360, 640, 'europe', 'en', 16], [320, 568, 'usa', 'en', 16], [844, 390, 'poland', 'pl', 16], [1280, 800, 'usa', 'en', 16]] as const) {
  test.describe(`${width}x${height} ${edition} ${textSize}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100 })
    test('the pieces leave names, tags and prices in view', async ({ page }) => {
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await open(page, 6, edition, locale)
      const problems = await coveredTexts(page)
      expect(problems, `${problems.length} problems`).toEqual([])
    })
  })
}

test.describe('on the way', () => {
  for (const [side, start] of [['bottom', 1], ['left', 11], ['top', 21], ['right', 31]] as const) {
    test.describe(side, () => {
      test.use({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true, e2eConfig: { playerPositions: [start, 10], dice: [3, 4] } })
      test('a piece hops over the table, not over the names', async ({ game, page }) => {
        await game.startGame()
        await page.evaluate(() => {
          const texts = Array.from(document.querySelectorAll('.board > .space:not(.space--corner) .space__name > *')).filter((text) => text.getClientRects().length > 0).map((text) => {
            const range = document.createRange()
            range.selectNodeContents(text)
            return [text.textContent, range.getBoundingClientRect()] as const
          })
          const seen = { frames: 0, covered: [] as string[] }
          Object.assign(window, { seen })
          const look = () => {
            const box = document.querySelector('.token--moving')?.getBoundingClientRect()
            if (box) {
              seen.frames++
              const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
              for (const [name, rect] of texts) {
                const covered = box.width / 2 - Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom))
                if (covered > 1) seen.covered.push(`${name} by ${covered.toFixed(1)} px`)
              }
            }
            requestAnimationFrame(look)
          }
          look()
        })
        await game.roll()
        await expect(page.locator('.board > .space').nth(start + 7).locator('.token[data-player-number="1"]:not(.token--moving)')).toHaveCount(1, { timeout: 8_000 })
        const seen = await page.evaluate(() => (window as unknown as { seen: { frames: number; covered: string[] } }).seen)
        expect(seen.frames).toBeGreaterThan(5)
        expect(seen.covered).toEqual([])
      })
    })
  }
})

test.describe('the corner of Jail', () => {
  test.use({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true })
  test('who sits is behind bars, who visits is not, also in the cards', async ({ page }) => {
    await open(page, 4, 'usa', 'en', [{ position: 10, inJail: true }, { position: 10 }, { position: 10, inJail: true }, { position: 24 }])
    const jailed = (all: Element[]) => all.map((piece) => getComputedStyle(piece, '::after').backgroundImage.includes('linear-gradient'))
    expect(await page.locator('.board > .space').nth(10).locator('.token').evaluateAll(jailed)).toEqual([true, false, true])
    expect(await page.locator('.player-hud__token').evaluateAll(jailed)).toEqual([true, false, true, false])
    await expect(page.locator('.player-hud').getByRole('img', { name: 'in Jail' })).toHaveCount(2)
  })
})

for (const [width, height, textSize] of [[412, 839, 16], [412, 867, 16], [412, 839, 24], [360, 640, 16], [280, 653, 16], [844, 390, 16]] as const) {
  test.describe(`cards at ${width}x${height} ${textSize}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })
    test('the names of four players are whole, and only a very long one ends in dots', async ({ page }) => {
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await open(page, 4, 'usa', 'en', NAMES.map((name, seat) => ({ name, cash: [1285, 640, 2110, 95][seat], position: 10, inJail: seat === 0 })))
      const cards = await page.locator('.player-hud__name-text').evaluateAll((names) => names.map((name) => {
        const style = getComputedStyle(name)
        return { name: name.textContent, size: parseFloat(style.fontSize), room: name.clientWidth, needs: name.scrollWidth, fades: style.maskImage !== 'none', dots: style.textOverflow === 'ellipsis' }
      }))
      const label = JSON.stringify(cards)
      expect(cards.filter(({ needs, room, fades, dots }) => fades || (needs > room && !dots)), label).toEqual([])
      expect(cards.filter(({ size }) => size < 8.9), label).toEqual([])
      if (width >= 412) expect(cards.slice(0, 3).filter(({ needs, room }) => needs > room), label).toEqual([])
    })
  })
}
