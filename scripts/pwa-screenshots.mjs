// Pictures for the install dialog, taken from a game in progress.
// Needs the app in e2e mode, which reads the state below: npm run dev -- --mode e2e
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173/monopoly/'
const outputDir = 'public/screenshots'
const phone = { width: 390, height: 844 }

const game = {
  playerPositions: [2, 24, 12],
  playerCash: [820, 1430, 695],
  propertyOwners: { 1: 0, 3: 0, 5: 1, 6: 1, 8: 1, 9: 1, 11: 2, 13: 2, 14: 2, 16: 0, 18: 0, 19: 0, 25: 1, 31: 2, 32: 2, 34: 2, 37: 0, 39: 0 },
  buildings: { 6: 2, 8: 2, 9: 3, 11: 1, 13: 1, 14: 1, 16: 4, 18: 4, 19: 'hotel', 37: 3, 39: 4 },
  // The development server runs state updates twice, so one roll takes two pairs.
  dice: [4, 6, 4, 6],
}

const shots = [
  { name: 'monopoly-narrow', viewport: phone, scale: 2, take: async () => {} },
  {
    name: 'monopoly-narrow-buy', viewport: phone, scale: 2,
    state: { ...game, playerPositions: [11, 24, 12] },
    take: async (page) => {
      await page.locator('.mobile-action-bar__actions > button').first().tap()
      await page.locator('[data-game-sheet="purchase"]').waitFor()
    },
  },
  { name: 'monopoly-narrow-properties', viewport: phone, scale: 2, take: (page) => page.locator('#mobile-tab-properties').tap() },
  { name: 'monopoly-wide', viewport: { width: 1280, height: 900 }, scale: 1, take: async () => {} },
]

await mkdir(outputDir, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  await Promise.all(shots.map(async ({ name, viewport, scale, state = game, take }) => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: scale > 1, isMobile: scale > 1, reducedMotion: 'reduce', locale: 'en-US' })
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error))
    await page.addInitScript((value) => Object.defineProperty(window, '__MONOPOLY_E2E__', { value }), state)

    await page.goto(baseUrl, { waitUntil: 'networkidle' })
    await page.locator('.setup__add-player').click()
    for (const [index, player] of ['Anna', 'Ben', 'Clara'].entries()) await page.locator('.setup__player-name').nth(index).fill(player)
    await page.locator('.setup__start').click()
    await page.locator('.board').waitFor()
    await take(page)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${outputDir}/${name}.png`, animations: 'disabled' })

    if (pageErrors.length) throw new Error(`${name}: ${pageErrors.map((error) => error.message).join('; ')}`)
    await context.close()
  }))
} finally {
  await browser.close()
}
