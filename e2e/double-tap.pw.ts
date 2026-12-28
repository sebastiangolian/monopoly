import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures'

const read = (page: Page) => page.evaluate(() => {
  const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
  return { phase: game.phase, current: game.current, bidder: game.auction?.currentBidderId, bid: game.auction?.currentBid, rolls: game.events.filter((event: { type: string }) => event.type === 'diceRolled').length }
})
/** Two people play; the game starts from a prepared moment. */
async function prepare(page: Page, change: object) {
  await page.goto('/')
  await page.locator('.setup__start').click()
  await page.evaluate((part) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    Object.assign(save.game, part)
    save.game.players[0].position = 6
    localStorage.setItem('prepared', JSON.stringify(save))
  }, change)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  // Sheets have slid in, and the tap on "Resume" is long over.
  await page.waitForTimeout(700)
}
/** As a finger does it: twice in the same place, whatever is there the second time. */
async function doubleTap(page: Page, button: Locator, pause = 150) {
  const box = (await button.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.click(x, y)
  await page.waitForTimeout(pause)
  await page.mouse.click(x, y)
  await page.waitForTimeout(500)
}
const act = '.mobile-action-bar__actions > button'
const auction = { phase: 'auction', auction: { propertyIndex: 6, participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }], turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null } }

for (const [width, height] of [[390, 740], [844, 390], [1280, 800]] as const) {
  test.describe(`${width}x${height}: a double tap`, () => {
    test.use({ viewport: { width, height } })
    test('ends the turn without a roll for the next player', async ({ page }) => {
      await prepare(page, { phase: 'endTurn' })
      await doubleTap(page, page.locator(act).first())
      expect(await read(page)).toMatchObject({ phase: 'roll', current: 1, rolls: 0 })
      // The next player rolls a moment later with the same button.
      await page.locator(act).first().click()
      await expect.poll(async () => (await read(page)).rolls).toBe(1)
    })

    test('passes, and stays in the auction', async ({ page }) => {
      await prepare(page, { phase: 'decision' })
      await doubleTap(page, page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary'))
      expect(await read(page)).toMatchObject({ phase: 'auction', bidder: 0 })
    })

    test('bids or leaves for one player, not for the next one', async ({ page }) => {
      await prepare(page, auction)
      await doubleTap(page, page.locator('.panel__auction-raises button').first())
      expect(await read(page)).toMatchObject({ phase: 'auction', bidder: 1, bid: 10 })
      await doubleTap(page, page.locator('.panel__auction-drop'))
      expect(await read(page)).toMatchObject({ phase: 'endTurn', current: 0 })
    })
  })
}

test('on a slow device the time for a double tap begins when the next button is on the screen', async ({ page }) => {
  await prepare(page, { phase: 'endTurn' })
  // The answer to the first tap takes half a second.
  await page.evaluate(() => document.body.addEventListener('click', () => {
    const end = performance.now() + 500
    while (performance.now() < end) { /* busy */ }
  }, { capture: true, once: true }))
  await doubleTap(page, page.locator(act).first())
  expect(await read(page)).toMatchObject({ phase: 'roll', current: 1, rolls: 0 })
})

test('quick taps in other places are not held up', async ({ page }) => {
  await prepare(page, { phase: 'decision' })
  const place = async (button: Locator) => { const box = (await button.boundingBox())!; return [box.x + box.width / 2, box.y + box.height / 2] as const }
  await page.mouse.click(...await place(page.locator('[data-game-sheet="purchase"] .panel__debt-actions > button').first()))
  await expect(page.locator('[data-game-sheet="purchase"]')).toHaveCount(0)
  await page.mouse.click(...await place(page.locator(act).first()))
  await expect.poll(() => read(page)).toMatchObject({ phase: 'roll', current: 1 })
})
