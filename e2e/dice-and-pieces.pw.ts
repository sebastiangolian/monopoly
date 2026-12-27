import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// The dice say what was thrown at a glance and only show faces that meet on a real die;
// the figure of every playing piece stands out from the colour of its player, wherever it is.

const OWNERS = { 1: 0, 3: 1, 6: 2, 8: 3, 11: 4, 12: 5, 13: 3, 39: 3 }

/** Opens a game of six in the given state. */
async function open(page: Page, game: Record<string, unknown>) {
  if (!await page.evaluate(() => localStorage.getItem('base')).catch(() => null)) {
    await page.goto('/')
    for (let seat = 2; seat < 6; seat++) await page.locator('.setup__add-player').click()
    await page.locator('.setup__start').click()
    await expect(page.locator('.board .token')).toHaveCount(6)
    await page.evaluate(() => localStorage.setItem('base', localStorage.getItem('monopoly.game.save')!))
  }
  await page.goto('icon.svg')
  await page.evaluate(([owners, state]) => {
    const save = JSON.parse(localStorage.getItem('base')!)
    Object.assign(save.game, { phase: 'endTurn', owners }, state)
    save.game.players.forEach((player: object, seat: number) => Object.assign(player, { position: 2 + seat * 5 }))
    localStorage.setItem('monopoly.game.save', JSON.stringify(save))
  }, [OWNERS, game] as const)
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await expect(page.locator('.board .token')).toHaveCount(6)
}

for (const [width, height, textSize, scheme] of [[412, 783, 16, 'light'], [412, 839, 16, 'dark'], [412, 867, 24, 'light'], [360, 640, 16, 'light'], [320, 568, 16, 'light'], [280, 653, 16, 'light'], [844, 390, 16, 'light'], [915, 412, 16, 'dark'], [768, 1024, 16, 'light'], [1280, 800, 16, 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${scheme}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('both dice show the thrown value on top, for every value', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      for (const value of [1, 2, 3, 4, 5, 6]) {
        const thrown = [value, value % 6 + 1]
        await open(page, { current: 0, dice: thrown })
        const look = await page.evaluate(() => {
          const text = Array.from(document.querySelectorAll('.phone-space-card, .phone-status__event, .phone-status__turn')).map((element) => [element.className, element.getBoundingClientRect()] as const)
          return Array.from(document.querySelectorAll<SVGSVGElement>('.phone-status__dice .die')).map((die) => {
            const faces = Array.from(die.querySelectorAll<SVGGElement>('.die__face')).filter((face) => getComputedStyle(face).visibility === 'visible').map((face) => {
              const { a, b, c, d } = face.getScreenCTM()!
              return { pips: face.querySelectorAll('.die__pip').length, area: Math.round(Math.abs(a * d - b * c) * 1000) / 1000 }
            }).sort((one, other) => other.area - one.area)
            const box = die.querySelector('.die__rim')!.getBoundingClientRect()
            const covers = text.filter(([, other]) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top).map(([name]) => name)
            const pip = die.querySelector('.die__face[visibility=visible] .die__pip')!.getBoundingClientRect()
            return { faces, covers, pip: Math.round(pip.height * 10) / 10, size: Math.round(box.width) }
          })
        })
        const label = `${thrown}: ${JSON.stringify(look)}`
        expect(look.map(({ faces }) => faces[0].pips), label).toEqual(thrown)
        for (const { faces, covers, size } of look) {
          expect(faces.length, label).toBeGreaterThanOrEqual(2)
          expect(faces.filter(({ pips }) => faces.some((other) => other.pips + pips === 7)), label).toEqual([])
          expect(faces[1].area / faces[0].area, label).toBeLessThan(0.5)
          expect(covers, label).toEqual([])
          expect(size, label).toBeGreaterThanOrEqual(28)
        }
      }
    })
  })
}

/** The contrast between the figure and the token of every piece in view, from the pixels of a picture. */
async function figureContrast(page: Page, selector: string) {
  const picture = (await page.screenshot()).toString('base64')
  return page.evaluate(async ([source, pieces]) => {
    const image = new Image()
    image.src = `data:image/png;base64,${source}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(image, 0, 0)
    const scale = image.width / innerWidth
    const luminance = (rgb: readonly number[]) => {
      const [r, g, b] = rgb.map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return Array.from(document.querySelectorAll(pieces)).flatMap((piece) => {
      const box = piece.getBoundingClientRect()
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      // The end of a long tab is under the bar.
      if (!box.width || (!piece.closest('.mobile-action-bar') && box.bottom > document.querySelector('.mobile-action-bar')!.getBoundingClientRect().top)) return []
      // The middle of the token: half figure, half colour, without the rim.
      const radius = box.width * 0.28
      const values: number[] = []
      for (let dx = -radius; dx <= radius; dx += 1 / scale) for (let dy = -radius; dy <= radius; dy += 1 / scale) {
        if (Math.hypot(dx, dy) <= radius) values.push(luminance([...context.getImageData(Math.round((x + dx) * scale), Math.round((y + dy) * scale), 1, 1).data.slice(0, 3)]))
      }
      values.sort((a, b) => a - b)
      const [dark, light] = [0.12, 0.88].map((part) => values[Math.floor(values.length * part)])
      return [{ piece: `${piece.className} of ${piece.getAttribute('aria-label') ?? (piece.closest('[data-player-number]') as HTMLElement | null)?.dataset.playerNumber}`, size: Math.round(box.width), contrast: Math.round((light + 0.05) / (dark + 0.05) * 100) / 100 }]
    })
  }, [picture, selector] as const)
}

test.describe('the figures of the pieces', () => {
  test.use({ viewport: { width: 412, height: 783 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625 })
  test('stand out from the colour of the player on the board, in the cards and in the tabs', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // The player with the yellow piece and the one with the orange piece have dark figures, all others white ones.
    for (const current of [0, 3, 5]) {
      await open(page, { current, dice: [1, 2] })
      const onBoard = await figureContrast(page, '.board .token, .player-hud__token, .phone-status__token, .mobile-action-bar .token')
      expect(onBoard.length, JSON.stringify(onBoard)).toBeGreaterThanOrEqual(13)
      expect(onBoard.filter(({ contrast }) => contrast < 4), JSON.stringify(onBoard)).toEqual([])
      for (const tab of ['players', 'properties']) {
        await page.locator(`#mobile-tab-${tab}`).click()
        await page.waitForTimeout(200)
        const inTab = await figureContrast(page, '.panel__players .token, .panel__properties-owner .token')
        expect(inTab.length, tab).toBeGreaterThan(0)
        expect(inTab.filter(({ contrast }) => contrast < 4), `${tab}: ${JSON.stringify(inTab)}`).toEqual([])
      }
    }
  })
})
