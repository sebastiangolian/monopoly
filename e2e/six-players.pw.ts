import { test, expect } from './fixtures'
import type { Page } from '@playwright/test'

type Save = { game: { players: Array<Record<string, unknown> & { id: number }> } & Record<string, unknown> }
const NAMES = ['Aleksandra', 'Bartłomiej', 'Krzysztof', 'Małgorzata', 'Wojciech', 'Zuzanna']
const CASH = [1500, 12345, 40, 2875, 960, 10000]
const OWNERS = { 1: 0, 3: 1, 5: 2, 6: 3, 8: 4, 9: 5, 11: 5, 12: 4, 13: 3, 14: 2, 37: 5, 39: 4 }

/** Opens the saved game with six long names, after the given changes. */
async function open(page: Page, changes: Record<string, unknown>, position: number) {
  await page.evaluate(([game, names, cash, place]) => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!) as Save
    Object.assign(save.game, game)
    save.game.players.forEach((player, seat) => Object.assign(player, { name: names[seat], cash: cash[seat], position: seat === 5 ? 24 : place }))
    localStorage.setItem('prepared', JSON.stringify(save))
  }, [changes, NAMES, CASH, position] as const)
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await page.waitForTimeout(300)
}

/** What is cut or covered among the cards of the players at the top or beside the board. */
const cardProblems = (page: Page) => page.locator('.player-hud').evaluate((hud) => {
  const actions = document.querySelector('.mobile-action-bar')!.getBoundingClientRect()
  return Array.from(hud.querySelectorAll('.player-hud__card')).flatMap((card, seat) => {
    const box = card.getBoundingClientRect()
    const cash = card.querySelector('.player-hud__cash')!
    const range = document.createRange()
    range.selectNodeContents(cash)
    const text = range.getBoundingClientRect()
    return [
      ...(text.right > box.right - 1 || text.left < box.left || cash.scrollWidth > cash.clientWidth + 1 ? [`${seat}: cash`] : []),
      ...(box.top < 0 || box.left < 0 || box.right > innerWidth ? [`${seat}: outside`] : []),
      ...(box.bottom > actions.top && box.right > actions.left && box.top < actions.bottom ? [`${seat}: under the actions`] : []),
    ]
  })
})

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [390, 740, 24, 'es', 'light'], [360, 640, 16, 'es', 'dark'], [280, 653, 16, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [568, 320, 16, 'pl', 'light'], [844, 390, 24, 'es', 'light'], [768, 1024, 16, 'en', 'light'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('six players fit on the screen', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      const shot = (name: string) => page.screenshot({ path: `test-results/six-${width}-${textSize}-${name}.png` })
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      for (let seat = 2; seat < 6; seat++) await page.locator('.setup__add-player').click()
      await expect(page.locator('.setup__add-player')).toHaveCount(0)
      await page.locator('.setup__start').click()
      await expect(page.locator('.player-hud__card')).toHaveCount(6)
      // Six different colours and pieces wait on GO.
      const tokens = page.locator('.board > .space').first().locator('.token')
      await expect(tokens).toHaveCount(6)
      expect(new Set(await tokens.evaluateAll((all) => all.map((token) => getComputedStyle(token).backgroundColor))).size).toBe(6)
      await shot('start')
      // "Player 5" and "Player 6" are told apart by the end of the name.
      await page.locator('.mobile-action-bar__trade').click()
      await expect(page.locator('.trade-form__partner')).toHaveCount(5)
      expect(await page.locator('.trade-form__partner-name').evaluateAll((names) => names.filter((name) => name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1).length), 'cut default names').toBe(0)
      await shot('partners')
      await page.keyboard.press('Escape')

      await open(page, { current: 5, phase: 'endTurn', dice: [1, 2], owners: OWNERS }, 0)
      expect(await cardProblems(page), 'the board').toEqual([])
      await shot('board')
      // Five partners take no more than two or three rows: the streets below them are in view.
      await page.locator('.mobile-action-bar__trade').click()
      const partners = page.locator('.trade-form__partner')
      await expect(partners).toHaveCount(5)
      await shot('trade')
      expect(await partners.evaluateAll((all) => ({
        rows: new Set(all.map((partner) => Math.round(partner.getBoundingClientRect().top))).size,
        cut: all.filter((partner) => partner.querySelector('small')!.getBoundingClientRect().right > partner.getBoundingClientRect().right).length,
        low: all.filter((partner) => partner.getBoundingClientRect().height < 44).length,
        dots: all.map((partner) => partner.querySelector('.trade-form__partner-name')!).filter((name) => name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1).map((name) => name.textContent),
      }))).toEqual({ rows: width < 300 || (textSize > 16 && width < 800) ? 3 : width === 568 || width === 768 ? 1 : 2, cut: 0, low: 0, dots: [] })
      // The tick of the chosen partner moves nothing and covers neither the name nor the money.
      const heights = () => partners.evaluateAll((all) => all.map((partner) => Math.round(partner.getBoundingClientRect().height)))
      const before = await heights()
      for (let seat = 0; seat < 5; seat++) {
        await partners.nth(seat).click()
        await expect(partners.nth(seat).locator('input')).toBeChecked()
        expect(await heights(), `the cards with partner ${seat} chosen`).toEqual(before)
        expect(await partners.nth(seat).evaluate((partner) => {
          const box = partner.getBoundingClientRect()
          const tick = getComputedStyle(partner, '::after')
          const right = box.left + partner.clientLeft + parseFloat(tick.left) + parseFloat(tick.width)
          const top = box.bottom - partner.clientLeft - parseFloat(tick.bottom) - parseFloat(tick.height)
          return ['.trade-form__partner-token', '.trade-form__partner-name', 'small'].filter((part) => {
            const covered = partner.querySelector(part)!.getBoundingClientRect()
            return covered.left < right - 1 && covered.bottom > top + 1
          })
        }), `under the tick of partner ${seat}`).toEqual([])
      }
      await shot('trade-chosen')
      await page.keyboard.press('Escape')
      await expect(partners).toHaveCount(0)
      await page.locator('#mobile-tab-players').click()
      await page.waitForTimeout(200)
      expect(await cardProblems(page), 'an open tab').toEqual([])
      await shot('players')

      await open(page, { phase: 'decision' }, 10)
      await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click()
      const auction = page.locator('[data-game-sheet="auction"]')
      await expect(auction.locator('.panel__auction-participants li')).toHaveCount(6)
      await page.waitForTimeout(400)
      await shot('auction')
      // Whoever bids is known by the whole name or by the piece.
      expect(await auction.locator('.panel__auction-participants li').evaluateAll((bidders) => bidders.filter((bidder) => {
        const [name, piece, cash] = ['name', 'token', 'cash'].map((part) => bidder.querySelector(`.panel__auction-${part}`)!)
        return (name.scrollWidth > name.clientWidth + 1 && piece.getBoundingClientRect().width < 10) || cash.getBoundingClientRect().right > bidder.getBoundingClientRect().right
      }).length), 'unknown bidders').toBeLessThanOrEqual(height > width && (width < 300 || textSize > 16) ? 6 : 0)
      await expect(auction.locator('button').last(), 'the way out of the auction').toBeInViewport({ ratio: 1 })
      // Somebody leads and somebody is out: their notes take a line more.
      await page.waitForTimeout(300)
      await auction.locator('.panel__auction-raises button').first().click()
      await page.waitForTimeout(600)
      await auction.locator('button').last().click()
      await expect(auction.locator('li[data-status="dropped"]')).toHaveCount(1)
      await shot('auction-later')
      await expect(auction.locator('button').last(), 'the way out later on').toBeInViewport({ ratio: 1 })
    })
  })
}

test('the result of a game with six players', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (let seat = 2; seat < 6; seat++) await page.locator('.setup__add-player').click()
  await page.locator('.setup__start').click()
  await open(page, { current: 5, phase: 'endTurn', dice: [1, 2], owners: OWNERS, round: 3, worthHistory: [CASH.map(() => 1500), CASH.map((_, seat) => 1500 + seat * 100), CASH.map((_, seat) => 2500 - seat * 150)] }, 0)
  await page.locator('.header__settings-button').click()
  await page.getByRole('button', { name: 'Finish the game' }).click()
  await page.getByRole('button', { name: 'Finish and show the result' }).click()
  await expect(page.locator('.panel__standings').first().locator('tbody tr')).toHaveCount(6)
  await page.screenshot({ path: 'test-results/six-result.png' })
  const wide = await page.locator('.panel__game-over').evaluate((sheet) => [sheet, ...sheet.querySelectorAll('*')].filter((element) => element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX === 'auto').map(({ className }) => String(className)))
  expect(wide).toEqual([])
  await page.locator('.panel__game-over svg').first().scrollIntoViewIfNeeded()
  await page.locator('.panel__game-over').evaluate((sheet) => sheet.scrollBy(0, 500))
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/six-chart.png' })
})

for (const [width, height] of [[844, 390], [568, 320], [390, 740]] as const) test(`a bankrupt player leaves the cash of the others readable at ${width}x${height}`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await page.addInitScript(() => localStorage.setItem('monopoly-language', 'es'))
  await page.goto('/')
  for (let seat = 2; seat < 6; seat++) await page.locator('.setup__add-player').click()
  await page.locator('.setup__start').click()
  await page.locator('#mobile-tab-players').click()
  const size = () => page.locator('.player-hud__cash').first().evaluate((cash) => getComputedStyle(cash).fontSize)
  const before = await size()
  // Only the number of letters matters here.
  await open(page, { current: 5, phase: 'endTurn', dice: [1, 2], owners: {} }, 0)
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!) as Save
    save.game.players.forEach((player) => Object.assign(player, player.id === 1 ? { cash: 0, bankrupt: true, position: -1 } : { cash: 1500 }))
    save.game.bankruptcyOrder = [1]
    localStorage.setItem('prepared', JSON.stringify(save))
  })
  await page.goto('icon.svg')
  await page.evaluate(() => localStorage.setItem('monopoly.game.save', localStorage.getItem('prepared')!))
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await page.locator('#mobile-tab-players').click()
  await expect(page.locator('.player-hud__card').nth(1)).toContainText('En bancarrota')
  expect(await size()).toBe(before)
})
