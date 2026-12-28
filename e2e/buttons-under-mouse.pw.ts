import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { openPlayers } from './helpers'
import { EDITIONS } from '../src/editions'
import { NAMED_SPACES, toOwnEditionId } from '../src/editions/own'
import { boardLink } from '../src/game/shared-board'

/** Buttons whose words have too little contrast while the mouse is over them. */
async function paleButtons(page: Page, scope: string): Promise<string[]> {
  await page.waitForTimeout(250)
  const pale: string[] = []
  await expect(page.locator(`${scope} button:enabled:visible`).first(), scope).toBeVisible()
  for (const button of await page.locator(`${scope} button:enabled`).all()) {
    if (!await button.isVisible()) continue
    await button.hover({ timeout: 2_000 })
    // The colours change within 140 ms.
    await page.waitForTimeout(170)
    const found = await button.evaluate((element) => {
      const parts = (color: string) => { const [r, g, b, a = 1] = color.match(/[\d.]+/g)!.map(Number); return color.startsWith('color(srgb') ? [r * 255, g * 255, b * 255, a] : [r, g, b, a] }
      const light = (color: number[]) => color.slice(0, 3).map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
      const text = [element, ...element.querySelectorAll('*')].reverse().find((part) => Array.from(part.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()))
      if (!text) return null
      let ground: Element | null = text
      while (ground && parts(getComputedStyle(ground).backgroundColor)[3] < 0.95) {
        // A pattern or a gradient has no single colour to compare with.
        if (getComputedStyle(ground).backgroundImage !== 'none') return null
        ground = ground.parentElement
      }
      const [front, back] = [light(parts(getComputedStyle(text).color)), light(ground ? parts(getComputedStyle(ground).backgroundColor) : [255, 255, 255])]
      const contrast = (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05)
      return contrast < 4.5 ? `${element.textContent!.trim()}: ${contrast.toFixed(1)}` : null
    })
    if (found) pale.push(found)
  }
  return pale
}

for (const colorScheme of ['light', 'dark'] as const) test.describe(colorScheme, () => {
  test.use({ viewport: { width: 1280, height: 800 }, colorScheme })
  test('the words of every button can be read under the mouse', async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme })
    await page.goto('/')
    for (let seat = 2; seat < 4; seat++) await page.locator('.setup__add-player').click()
    expect(await paleButtons(page, '.setup'), 'the new game form').toEqual([])
    await page.locator('.setup__player-order').click()
    expect(await paleButtons(page, 'dialog[open]'), 'the order of the players').toEqual([])
    await page.keyboard.press('Escape')
    await page.locator('.setup__edition--own input').click()
    expect(await paleButtons(page, 'dialog[open]'), 'an own board').toEqual([])
    await page.keyboard.press('Escape')
    const link = boardLink(toOwnEditionId({ base: 'usa', name: 'Seaside', names: NAMED_SPACES.map(() => '') }, EDITIONS.usa), page.url())
    await page.goto('about:blank')
    await page.goto(link)
    expect(await paleButtons(page, '.shared-board:has(.shared-board__take)'), 'a board from a link').toEqual([])
    await page.keyboard.press('Escape')
    await page.locator('.setup__start').click()

    const load = async (changes: Record<string, unknown>) => {
      await page.evaluate((values) => {
        const save = JSON.parse(localStorage.getItem('start') ?? localStorage.getItem('monopoly.game.save')!)
        localStorage.setItem('start', JSON.stringify(save))
        Object.assign(save.game, values)
        localStorage.setItem('prepared', JSON.stringify(save))
      }, changes)
      await page.goto('icon.svg')
      await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
      await page.goto('/')
      expect(await paleButtons(page, '.setup--saved'), 'the saved game').toEqual([])
      await page.locator('.setup--saved .setup__start').click()
    }
    const owners = { 1: 0, 3: 0, 5: 1, 6: 0, 8: 1, 39: 0 }
    await load({ current: 0, phase: 'endTurn', dice: [1, 2], owners, buildings: { 1: 2, 3: 2 }, mortgaged: [6] })
    expect(await paleButtons(page, '.mobile-action-bar'), 'the next action').toEqual([])
    for (const [index, name] of [[1, 'a street to build on'], [6, 'a mortgaged street'], [39, 'a street to mortgage'], [5, 'a space of somebody else']] as const) {
      await page.locator('.board > .space').nth(index).locator('.space__details-trigger').click()
      expect(await paleButtons(page, '.space-dialog__backdrop'), name).toEqual([])
      await page.keyboard.press('Escape')
      await expect(page.locator('.space-dialog__backdrop')).toHaveCount(0)
    }
    await page.locator('#mobile-tab-properties').click()
    expect(await paleButtons(page, '#mobile-properties-panel'), 'the properties').toEqual([])
    await page.locator('#mobile-tab-players').click()
    await openPlayers(page)
    await page.locator('.change-player__open').first().click()
    expect(await paleButtons(page, 'dialog[open]'), 'another player').toEqual([])
    await page.keyboard.press('Escape')
    await page.locator('#mobile-tab-game').click()
    await page.locator('.mobile-action-bar__trade').click()
    await page.locator('.trade-form__partner').first().click()
    expect(await paleButtons(page, '[data-game-sheet="trade-create"]'), 'a trade').toEqual([])
    await page.keyboard.press('Escape')
    await page.locator('.header__settings-button').click()
    expect(await paleButtons(page, '.header__settings'), 'the settings').toEqual([])
    await page.locator('.header__finish').click()
    expect(await paleButtons(page, '[role="alertdialog"]'), 'the end of the game').toEqual([])

    await load({ phase: 'decision', dice: [1, 2], owners: {} , players: await page.evaluate(() => (JSON.parse(localStorage.getItem('start')!) as { game: { players: object[] } }).game.players.map((player, seat) => ({ ...player, position: seat === 0 ? 3 : 0 }))) })
    expect(await paleButtons(page, '[data-game-sheet="purchase"]'), 'a purchase').toEqual([])
    await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click()
    expect(await paleButtons(page, '[data-game-sheet="auction"]'), 'an auction').toEqual([])
    await load({ phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: 100 }, dice: [1, 2], owners })
    expect(await paleButtons(page, '[data-game-sheet="debt"]'), 'a debt').toEqual([])
  })
})
