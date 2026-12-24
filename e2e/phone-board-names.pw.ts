import { test, expect } from './fixtures'

// Upright phones: the board fills the room between the players' cards and the action bar, and
// every space shows its name at the default zoom.

const editions = ['usa', 'europe', 'poland'] as const
// The smallest letters allowed: 360 px wide phones get smaller spaces than current large ones.
const viewports = [
  { width: 412, height: 780, smallest: 7 },
  { width: 390, height: 664, smallest: 7 },
  { width: 360, height: 640, smallest: 6.5 },
] as const

for (const { smallest, ...viewport } of viewports) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    for (const edition of editions) {
      test(`every space on a tall ${edition} board shows its name`, async ({ page }) => {
        await page.goto('/')
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.locator('.setup__start').tap()
        await expect(page.locator('.space__name-phone').first()).toBeVisible()

        const result = await page.evaluate(() => {
          const board = document.querySelector('.board')!.getBoundingClientRect()
          const gap = document.querySelector('.mobile-action-bar')!.getBoundingClientRect().top - document.querySelector('.player-hud')!.getBoundingClientRect().bottom
          const labels = Array.from(document.querySelectorAll('.space')).map((space) => {
            const name = space.querySelector<HTMLElement>('.space__name-phone')!
            const range = document.createRange()
            range.selectNodeContents(name)
            const [text, cell] = [range.getBoundingClientRect(), space.getBoundingClientRect()]
            const band = space.querySelector('.space__band')?.getBoundingClientRect()
            const outside = Math.max(cell.left - text.left, text.right - cell.right, cell.top - text.top, text.bottom - cell.bottom)
            const overBand = band ? Math.min(Math.min(text.right, band.right) - Math.max(text.left, band.left), Math.min(text.bottom, band.bottom) - Math.max(text.top, band.top)) : 0
            return { name: name.textContent, size: Math.round(parseFloat(getComputedStyle(name).fontSize) * 10) / 10, outside: Math.round(outside), overBand: Math.round(overBand) }
          })
          return { height: Math.round(board.height), gap: Math.round(gap), labels }
        })
        const label = `${viewport.width}x${viewport.height} ${edition}`
        expect(result.gap - result.height, `${label}: unused height around the board ${result.height} px of ${result.gap} px`).toBeLessThanOrEqual(16)
        expect(result.labels).toHaveLength(40)
        const broken = result.labels.filter((space) => space.outside > 1 || space.overBand > 2 || space.size < smallest)
        expect(broken, `${label}: names that do not fit or are too small ${JSON.stringify(broken)}`).toEqual([])
      })
    }
  })
}
