import { test, expect } from './fixtures'

// The board fills the room between the players' cards and the action bar (upright) or the height
// of the screen (on its side), and every space shows its name at the default zoom, also with an owner, houses and a mortgage.

// Every space that can be bought, shared by four players, with houses, hotels and mortgages.
const buyable = [1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 24, 25, 26, 27, 28, 29, 31, 32, 34, 35, 37, 39]
const owned = {
  propertyOwners: Object.fromEntries(buyable.map((index) => [index, index % 4])),
  buildings: { 1: 4, 3: 4, 16: 3, 18: 3, 19: 3, 21: 4, 23: 4, 24: 4, 37: 'hotel', 39: 'hotel' } as const,
  mortgagedProperties: [5, 11, 12, 15, 25, 27, 28, 32, 35, 9],
}

const editions = ['usa', 'europe', 'poland', 'spain'] as const
// The smallest letters allowed: 360 px wide phones get smaller spaces than current large ones.
const viewports = [
  { width: 412, height: 780, smallest: 8 },
  { width: 390, height: 664, smallest: 7 },
  { width: 360, height: 640, smallest: 6.5 },
  // An unfolded phone and a small tablet.
  { width: 673, height: 841, smallest: 8 },
  { width: 820, height: 1180, smallest: 8 },
  { width: 841, height: 673, smallest: 7 },
  { width: 1024, height: 768, smallest: 8 },
  { width: 1080, height: 810, smallest: 8 },
  { width: 932, height: 430, smallest: 8 },
  { width: 844, height: 390, smallest: 7 },
  // Small phones on their side show short names in the narrow top and bottom rows.
  { width: 667, height: 375, smallest: 5.8 },
  // A large tablet and computers.
  { width: 1024, height: 1366, smallest: 10 },
  { width: 1280, height: 800, smallest: 10 },
  { width: 1440, height: 900, smallest: 10 },
  { width: 1920, height: 1080, smallest: 12 },
] as const

for (const { smallest, ...viewport } of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    // Corners, taxes and cards are named in the player's language.
    for (const locale of [360, 667, 1280].includes(viewport.width) ? ['en', 'pl', 'es'] : ['en']) for (const edition of editions) for (const state of ['new', 'owned'] as const) {
      test.describe(`${locale} ${edition} ${state}`, () => {
        test.use({ e2eConfig: state === 'owned' ? owned : {} })
        test('every space shows its name', async ({ game, page }) => {
          void game // installs the owners before the app loads
          await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
          await page.goto('/')
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
          await page.locator('.setup__start').tap()
          await expect(page.locator('.space__name').first()).toBeVisible()

          const result = await page.evaluate(() => {
            const board = document.querySelector('.board')!.getBoundingClientRect()
            const gap = innerWidth > innerHeight ? innerHeight : document.querySelector('.mobile-action-bar')!.getBoundingClientRect().top - document.querySelector('.player-hud')!.getBoundingClientRect().bottom
            const labels = Array.from(document.querySelectorAll('.space')).map((space) => {
              const name = Array.from(space.querySelectorAll<HTMLElement>('.space__name-phone, .space__name-abbreviation')).find((text) => text.getClientRects().length > 0)!
              const range = document.createRange()
              range.selectNodeContents(name)
              const [text, cell] = [range.getBoundingClientRect(), space.getBoundingClientRect()]
              const band = space.querySelector('.space__band')?.getBoundingClientRect()
              const outside = Math.max(cell.left - text.left, text.right - cell.right, cell.top - text.top, text.bottom - cell.bottom)
              const overlap = (other?: DOMRect) => other ? Math.round(Math.min(Math.min(text.right, other.right) - Math.max(text.left, other.left), Math.min(text.bottom, other.bottom) - Math.max(text.top, other.top))) : 0
              const covered = Math.max(overlap(band), overlap(space.querySelector('.space__ownership')?.getBoundingClientRect()), overlap(space.querySelector('.space__buildings')?.getBoundingClientRect()), overlap(space.querySelector('.space__mortgage')?.getBoundingClientRect()))
              // The mortgage mark leaves the owner's initials readable.
              const [mark, tag] = [space.querySelector('.space__mortgage')?.getBoundingClientRect(), space.querySelector('.space__ownership-initials')?.getBoundingClientRect()]
              const initialsCovered = mark && tag ? Math.round(Math.min(Math.min(mark.right, tag.right) - Math.max(mark.left, tag.left), Math.min(mark.bottom, tag.bottom) - Math.max(mark.top, tag.top))) : 0
              return { name: name.textContent, size: Math.round(parseFloat(getComputedStyle(name).fontSize) * 10) / 10, outside: Math.round(outside), covered, initialsCovered }
            })
            return { height: Math.round(board.height), gap: Math.round(gap), labels }
        })
        const label = `${viewport.width}x${viewport.height} ${locale} ${edition} ${state}`
        expect(result.gap - result.height, `${label}: unused height around the board ${result.height} px of ${result.gap} px`).toBeLessThanOrEqual(16)
        expect(result.labels).toHaveLength(40)
        const broken = result.labels.filter((space) => space.outside > 1 || space.covered > 2 || space.initialsCovered > 1 || space.size < smallest)
        expect(broken, `${label}: names that do not fit, are covered or too small ${JSON.stringify(broken)}`).toEqual([])
        })
      })
    }
  })
}

for (const viewport of [{ width: 360, height: 560 }, { width: 412, height: 780 }, { width: 640, height: 360 }, { width: 844, height: 390 }]) {
  test.describe(`a crowded corner at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { playerPositions: [10, 10, 10, 10] } })

    test('four pieces leave its name readable and stay on the board', async ({ game, page }) => {
      void game
      await page.goto('/')
      for (let player = 2; player < 4; player++) await page.locator('.setup__add-player').tap()
      await page.locator('.setup__start').tap()
      const pieces = page.locator('.space--corner .space__tokens .token')
      await expect(pieces).toHaveCount(4)
      const result = await page.evaluate(() => {
        const board = document.querySelector('.board')!.getBoundingClientRect()
        const corner = document.querySelector('.space--corner:has(.token)')!
        const range = document.createRange()
        range.selectNodeContents(Array.from(corner.querySelectorAll('.space__name > *')).find((text) => text.getClientRects().length > 0)!)
        const name = range.getBoundingClientRect()
        const tokens = Array.from(corner.querySelectorAll('.token')).map((token) => token.getBoundingClientRect())
        return {
          nameCovered: Math.max(0, Math.round(Math.max(...tokens.map((token) => token.bottom)) - name.top)),
          outside: tokens.filter((token) => token.left < board.left || token.bottom > board.bottom).length,
          hidden: tokens.filter((token, index) => tokens.some((other, second) => second !== index && Math.hypot(token.x - other.x, token.y - other.y) < 11)).length,
        }
      })
      expect(result, JSON.stringify(result)).toEqual({ nameCovered: 0, outside: 0, hidden: 0 })
    })
  })
}
