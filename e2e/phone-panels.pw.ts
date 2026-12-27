import { test, expect } from './fixtures'
import { openPlayers } from './helpers'

// Panels over the phone board: houses as pictures, the current rent marked, the log with the players' pieces.

test.use({
  viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true,
  e2eConfig: { dice: [1, 3], propertyOwners: { 1: 0, 3: 0, 6: 1 }, buildings: { 1: 2, 3: 3, 6: 'hotel' } },
})

test('properties, space details and the log are drawn, not only described', async ({ game, page }) => {
  await game.startGame()
  await page.locator('#mobile-tab-properties').tap()
  await expect(page.locator('[data-space-index="3"] .panel__property-houses .is-built')).toHaveCount(3)

  await page.locator('#mobile-tab-game').tap()
  await page.locator('.space').nth(6).locator('.space__details-trigger').tap()
  const details = page.getByRole('dialog', { name: 'Oriental Avenue' })
  await expect(details.locator('tr.is-current')).toHaveText(/Hotel\$550/)
  await page.keyboard.press('Escape')

  await game.roll()
  await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
  await page.locator('#mobile-tab-log').tap()
  const newest = page.locator('.game-log__entry').first()
  await expect(newest.locator('.game-log__token')).toHaveAttribute('data-player-number', '1')
  // Only the sheet scrolls, never a second box inside it.
  expect(await page.locator('.game-log__entries').evaluate((list) => getComputedStyle(list).overflowY)).toBe('visible')
})

for (const viewport of [{ width: 360, height: 560 }, { width: 412, height: 780 }, { width: 640, height: 360 }, { width: 844, height: 390 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({
      viewport,
      e2eConfig: {
        propertyOwners: Object.fromEntries([1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 24, 25, 26, 27, 28, 29, 31, 32, 34, 35, 37, 39].map((index) => [index, index < 20 ? 0 : 1])),
        buildings: { 1: 4, 3: 4, 6: 'hotel', 8: 3, 9: 3 },
        mortgagedProperties: [5, 12],
        playerCash: [12_840, 7],
      },
    })

    test('everything a player owns lies there as deeds with their houses', async ({ game, page }) => {
      void game // installs the owners before the app loads
      for (const edition of ['usa', 'europe', 'poland']) for (const language of ['en', 'pl', 'es']) {
        const label = `${edition} ${language}`
        await page.addInitScript(() => localStorage.clear())
        await page.goto('/')
        await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(language)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.locator('form.setup input[type="text"]').first().fill('Aleksandra')
        await page.locator('.setup__start').tap()

        await page.locator('#mobile-tab-players').tap()
        await openPlayers(page)
        const deeds = page.locator('.panel__players > li').first().locator('.panel__owned-chip')
        await expect(deeds, label).toHaveCount(14)
        await expect(deeds.nth(0).locator('.building--house'), label).toHaveCount(4)
        await expect(page.locator('.panel__owned-chip .building--hotel'), label).toHaveCount(1)
        const problems = await page.evaluate(() => {
          const first = document.querySelector('.panel__players > li')!
          const [name, cash] = [first.querySelector('strong')!, first.querySelector('.panel__player-cash')!].map((part) => part.getBoundingClientRect())
          const cut = Array.from(document.querySelectorAll<HTMLElement>('.panel__owned-chip')).filter((deed) => deed.scrollWidth > deed.clientWidth + 1 || deed.scrollHeight > deed.clientHeight + 1)
          return [...cut.map((deed) => deed.textContent), ...(Math.abs(name.top + name.height / 2 - cash.top - cash.height / 2) > 6 && Math.abs(cash.top - name.bottom) > 6 ? [`the cash (${cash.top}) is neither beside the name (${name.top}) nor right below it`] : [])]
        })
        expect(problems, label).toEqual([])

        await page.locator('#mobile-tab-properties').tap()
        const heading = await page.evaluate(() => {
          const [name, bank] = ['.panel__properties-owner > span:last-child', '.panel__bank-supply'].map((selector) => document.querySelector(selector)!)
          const bankLeft = Math.min(...Array.from(bank.querySelectorAll('.building')).map((icon) => icon.getBoundingClientRect().left))
          const [left, right] = [name.getBoundingClientRect(), bank.getBoundingClientRect()]
          // The narrowest column has no room for both in a wide font: there the bank has the line below.
          const below = innerWidth === 640 && right.top >= left.bottom - 1
          return { sameLine: below || Math.abs(left.top + left.height / 2 - right.top - right.height / 2) < 4, nameCut: name.scrollWidth > name.clientWidth + 1, clear: below || left.right <= bankLeft }
        })
        expect(heading, label).toEqual({ sameLine: true, nameCut: false, clear: true })
      }
    })
  })
}
