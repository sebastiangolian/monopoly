import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { openPlayers } from './helpers'

// The tabs show what matters first: who has how much, whole colours, what an event cost.
// Rare actions and explanations are one tap away.

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> } }
type Locale = 'en' | 'pl' | 'es'

const KEY = 'monopoly.game.save'
const NAMES = ['Aleksandra Konstancj', 'Maksymilian Wiktoria', 'Mia', 'Tom', 'Zosia', 'Jan']
/** Player 1 has fifteen spaces with three whole colours, player 2 is bankrupt, player 4 has nothing. */
const RICH = {
  owners: { 1: 0, 3: 0, 6: 0, 8: 0, 9: 0, 11: 0, 13: 0, 14: 0, 5: 0, 15: 0, 25: 0, 12: 0, 28: 0, 39: 0, 24: 0, 26: 2, 27: 2, 31: 2 },
  buildings: { 1: 'hotel', 3: 'hotel', 6: 3, 8: 3, 9: 4 }, mortgaged: [5, 12, 39], bankrupt: true,
}
/** An ordinary game: everybody has something. */
const MIDDLE = {
  owners: { 1: 0, 3: 0, 5: 1, 6: 1, 8: 1, 9: 1, 11: 0, 12: 2, 13: 2, 14: 0, 15: 0, 16: 3, 18: 3, 19: 3, 21: 0, 23: 1, 24: 0, 26: 2, 27: 2, 31: 3, 35: 2, 37: 1, 39: 0 },
  buildings: { 1: 3, 3: 4, 6: 2, 8: 2, 9: 'hotel', 16: 1, 18: 1, 19: 2 }, mortgaged: [15, 12], bankrupt: false,
}

/** A game in the middle, resumed on the wanted tab: the last two of its players are computers. */
async function open(page: Page, { locale = 'pl' as Locale, players = 4, state = MIDDLE as typeof MIDDLE | typeof RICH, textSize = 16, names = NAMES }) {
  if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((value) => {
    localStorage.setItem('monopoly-language', value)
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => ({ released: false, addEventListener: () => {}, release: async () => {} }) } })
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true })
  }, locale)
  await page.goto('/')
  for (let seat = 2; seat < players; seat++) await page.locator('.setup__add-player').click()
  for (let seat = 0; seat < players; seat++) await page.locator('.setup__player-name').nth(seat).fill(names[seat])
  for (let seat = Math.max(1, players - 2); seat < players; seat++) await page.locator(`input[name="player-controller-${seat}"][value="computer"]`).evaluate((input: HTMLInputElement) => input.click())
  await page.locator('.setup__start').click()
  await expect(page.locator('.board')).toBeVisible()
  const save = await page.evaluate(([key, { owners, buildings, mortgaged, bankrupt }]) => {
    const stored = JSON.parse(localStorage.getItem(key)!)
    const seats = stored.game.players.length
    Object.assign(stored.game, {
      current: 0, phase: 'endTurn', dice: [3, 4], round: 9, buildings, mortgaged,
      owners: Object.fromEntries(Object.entries(owners).map(([index, owner]) => [index, owner % seats])),
    })
    stored.game.players.forEach((player: object, seat: number) => {
      Object.assign(player, { cash: [12_840, 10_640, 22_110, 95, 14_210, 38][seat], position: [16, 24, 5, 10, 7, 33][seat] })
      if (seat === 3) Object.assign(player, { inJail: true })
      if (seat === 1 && bankrupt) Object.assign(player, { bankrupt: true, cash: 0, position: -1 })
    })
    const events = [stored.game.events[0]]
    const add = (turn: number, actorId: number | null, type: string, details: object) => events.push({ id: events.length + 1, turn, actorId, type, ...details })
    add(1, 0, 'diceRolled', { dice: [1, 2], total: 3, doubles: false, context: 'turn' })
    add(1, 0, 'propertyPurchased', { propertyIndex: 3, price: 60 })
    add(2, null, 'auction', { action: 'started', propertyIndex: 12 })
    add(2, seats - 1, 'auction', { action: 'won', propertyIndex: 12, bidderId: seats - 1, amount: 140 })
    add(3, seats - 1, 'rentPaid', { propertyIndex: 3, debtorId: seats - 1, creditorId: 0, amount: 60, paid: 60, unpaid: 0 })
    add(4, 0, 'cashCollected', { amount: 200, reason: 'card' })
    add(4, 0, 'propertyFinancing', { action: 'mortgaged', propertyIndex: 15, amount: 100 })
    stored.game.events = events
    return JSON.stringify(stored)
  }, [KEY, state] as const)
  await page.goto('about:blank')
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [KEY, save] as const)
  await page.goto('/')
  await page.locator('.setup--saved .setup__start').click()
  await expect(page.locator('#mobile-tab-players')).toBeVisible()
}

/** Text that is cut, broken inside a word or outside the element it belongs to. */
const textProblems = (page: Page, root: string, box: string) => page.locator(root).evaluate((panel, selector) => {
  const found: string[] = []
  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT)
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const parent = text.parentElement!
    if (!parent.getClientRects().length || parent.getBoundingClientRect().width <= 1 || parent.closest('.sr-only')) continue
    const around = (parent.closest(selector) ?? panel).getBoundingClientRect()
    for (const word of text.textContent!.replaceAll('\u00ad', '-').matchAll(/\S+/g)) {
      const range = document.createRange()
      range.setStart(text, word.index)
      range.setEnd(text, word.index + word[0].length)
      const lines = Array.from(range.getClientRects())
      if (!word[0].includes('-') && new Set(lines.map((line) => Math.round(line.top))).size > 1) found.push(`broken: ${word[0]}`)
      const [left, right] = [Math.min(...lines.map((line) => line.left)), Math.max(...lines.map((line) => line.right))]
      if (left < around.left - 1 || right > around.right + 1) found.push(`outside: ${word[0]} ${Math.round(left)}-${Math.round(right)} of ${Math.round(around.left)}-${Math.round(around.right)}`)
    }
    if (getComputedStyle(parent).overflow === 'hidden' && (parent.scrollWidth > parent.clientWidth + 1 || parent.scrollHeight > parent.clientHeight + 1)) found.push(`cut: ${text.textContent}`)
  }
  return found
}, box)

const axe = async (page: Page, root: string) => {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const { violations } = await page.evaluate((selector) => (window as unknown as AxeWindow).axe.run(selector), root)
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`)
}

for (const [width, height] of [[412, 783], [412, 839], [412, 867]] as const) {
  test.describe(`Pixel ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    test('four players are compared without scrolling, and all settings are in view', async ({ page }) => {
      await open(page, { names: ['Aleksandra', 'Kuba', 'Mia', 'Tom'] })
      await page.locator('#mobile-tab-players').tap()
      const cards = await page.locator('.panel__players > li').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().bottom)))
      const floor = await page.locator('.mobile-action-bar').evaluate((bar) => Math.round(bar.getBoundingClientRect().top))
      expect(cards).toHaveLength(4)
      expect(cards[3], `the cards end at ${cards.join(', ')}, the actions start at ${floor}`).toBeLessThanOrEqual(floor)
      await page.locator('.header__settings-button').tap()
      const menu = await page.locator('.header__settings-menu').evaluate((element) => ({ scrolls: element.scrollHeight - element.clientHeight, bottom: element.getBoundingClientRect().bottom, tabs: document.querySelector('.mobile-panel-tabs')!.getBoundingClientRect().top }))
      expect(menu.scrolls, JSON.stringify(menu)).toBeLessThanOrEqual(0)
      expect(menu.bottom, JSON.stringify(menu)).toBeLessThanOrEqual(menu.tabs)
    })
  })
}

for (const [width, height, textSize, locale, players, scheme] of [
  [412, 783, 16, 'pl', 6, 'light'], [412, 867, 24, 'es', 4, 'dark'], [360, 640, 16, 'es', 6, 'dark'], [320, 568, 16, 'pl', 4, 'light'], [280, 653, 16, 'en', 4, 'light'],
  [280, 653, 24, 'pl', 4, 'dark'], [863, 304, 16, 'pl', 6, 'light'], [844, 390, 24, 'en', 4, 'dark'], [915, 412, 16, 'es', 2, 'light'],
  [768, 1024, 16, 'pl', 6, 'light'], [1280, 800, 16, 'en', 6, 'light'],
] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}, ${players} players`, () => {
    const phone = width < 1000
    test.use({ viewport: { width, height }, hasTouch: phone, isMobile: phone, colorScheme: scheme })

    test('nothing is cut in the tabs, and every target is large enough', async ({ page }) => {
      await open(page, { locale, players, textSize, state: players > 2 ? RICH : MIDDLE })
      await page.locator('#mobile-tab-players').click()
      const cards = page.locator('.panel__players > li')
      await expect(cards).toHaveCount(players)
      const amounts = await cards.evaluateAll((items) => items.map((item) => {
        const size = (selector: string) => { const element = item.querySelector(selector); return element ? parseFloat(getComputedStyle(element).fontSize) : null }
        return { cash: size('.panel__player-cash')!, worth: size('.panel__net-worth > strong'), name: size('strong')! }
      }))
      for (const { cash, worth, name } of amounts) {
        expect(cash, JSON.stringify(amounts)).toBeGreaterThanOrEqual(Math.max(16, name))
        if (worth !== null) expect(worth, JSON.stringify(amounts)).toBeGreaterThanOrEqual(13)
      }
      expect(await textProblems(page, '#mobile-players-panel', '.panel__players > li')).toEqual([])
      if (players > 2) await expect(cards.first().locator('.is-whole')).toHaveCount(4)
      const targets = await page.locator('.panel__player-more').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()).map((box) => Math.min(box.width, box.height)))
      expect(Math.min(...targets), targets.join(', ')).toBeGreaterThanOrEqual(44)

      await expect(page.locator('.change-player__open')).toHaveCount(0)
      await openPlayers(page)
      expect(await textProblems(page, '#mobile-players-panel', '.panel__owned-chip, .panel__players > li')).toEqual([])
      const change = await page.locator('.change-player__open').evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().height)))
      expect(Math.min(...change), change.join(', ')).toBeGreaterThanOrEqual(44)
      expect(await axe(page, '#mobile-players-panel')).toEqual([])

      await page.locator('#mobile-tab-properties').click()
      await expect(page.locator('.panel__property-group').first()).toHaveClass(/is-whole/)
      expect(await textProblems(page, '#mobile-properties-panel', '.panel__property-item, .panel__property-group')).toEqual([])
      const overlaps = await page.locator('.panel__property-card').evaluateAll((rows) => rows.flatMap((row) => {
        const [head, actions] = [row.querySelector('.panel__property-status')!, row.querySelector('.panel__property-actions')!].map((part) => part.getBoundingClientRect())
        return actions.width && head.right > actions.left + 1 && head.bottom > actions.top + 1 && actions.bottom > head.top + 1 ? [row.textContent] : []
      }))
      expect(overlaps).toEqual([])
      expect(await axe(page, '#mobile-properties-panel')).toEqual([])

      await page.locator('#mobile-tab-log').click()
      expect(await textProblems(page, '#mobile-log-panel', '.game-log__entry')).toEqual([])
      expect(await axe(page, '#mobile-log-panel')).toEqual([])

      await page.locator('.header__settings-button').click()
      expect(await textProblems(page, '.header__settings-menu', '.header__settings-menu')).toEqual([])
      const hint = page.locator('.header__preference-hint').first()
      await expect(hint).toBeHidden()
      const more = page.locator('.header__preference-more')
      for (const button of await more.all()) {
        const box = (await button.boundingBox())!
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      }
      await more.first().click()
      await expect(hint).toBeVisible()
      expect(await axe(page, '.header__settings-menu')).toEqual([])
    })

    test('no label of the tabs looks out under the settings', async ({ page }) => {
      await open(page, { locale, players, textSize })
      await page.locator('.header__settings-button').click()
      const seen = await page.evaluate(() => {
        const menu = document.querySelector('.header__settings-menu')!.getBoundingClientRect()
        return Array.from(document.querySelectorAll('.mobile-panel-tabs button > span'), (label) => ({ label: label.textContent, box: label.getBoundingClientRect() }))
          // Beside the menu or below it a label is whole; under it nothing of it may be left.
          .filter(({ box }) => box.right > menu.left && box.left < menu.right && box.top < menu.bottom + 24 && box.bottom > menu.bottom && menu.bottom > box.top - 24)
          .map(({ label, box }) => `${label} ${Math.round(box.top)}-${Math.round(box.bottom)}, the settings end at ${Math.round(menu.bottom)}`)
      })
      expect(seen).toEqual([])
    })
  })
}

test.describe('at a glance', () => {
  test.use({ viewport: { width: 412, height: 783 }, hasTouch: true, isMobile: true })

  test('an entry of the log has a mark, a plain sentence and its amount', async ({ page }) => {
    await open(page, {})
    await page.locator('#mobile-tab-log').tap()
    const entries = page.locator('.game-log__entry')
    await expect(entries).toHaveCount(8)
    const measured = await entries.evaluateAll((items) => items.map((item) => {
      const [box, sentence] = [item, item.querySelector('p')!].map((element) => element.getBoundingClientRect())
      const mark = Array.from(item.children).find((child) => {
        const { width, right } = child.getBoundingClientRect()
        return width >= 20 && right <= sentence.left
      })
      return { text: item.querySelector('p')!.textContent!, mark: Boolean(mark), indent: Math.round(sentence.left - box.left), amount: item.querySelector('.game-log__amount')?.textContent }
    }))
    expect(measured.filter(({ mark }) => !mark), 'an empty column on the left').toEqual([])
    expect(measured.filter(({ text }) => /🤖|\(Komputer/u.test(text)), 'signs inside a sentence').toEqual([])
    expect(measured.map(({ amount }) => amount)).toEqual(['+$100', '+$200', '−$60', '−$140', undefined, '−$60', undefined, undefined])
  })

  test('the keyboard opens the rest about a player and about a setting', async ({ page }) => {
    await open(page, { locale: 'en' })
    await page.locator('#mobile-tab-players').tap()
    const more = page.getByRole('button', { name: 'More about: Aleksandra Konstancj' })
    await more.focus()
    await page.keyboard.press('Enter')
    await expect(more).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Change the player Aleksandra Konstancj' })).toBeFocused()
    await more.press('Enter')
    await expect(page.locator('.change-player__open')).toHaveCount(0)
    // Without the names in view a screen reader still has every street with what stands on it.
    await expect(page.locator('.panel__players > li').first().getByRole('list', { name: 'Brown 2/2' }).getByRole('listitem')).toHaveText(['3Mediterranean Avenue, 3 houses', '4Baltic Avenue, 4 houses'])

    await page.locator('.header__settings-button').tap()
    const hints = page.getByRole('checkbox', { name: 'Hints' })
    await expect(hints).toHaveAccessibleDescription(/hard computer/)
    await page.getByRole('button', { name: 'More about: Hints' }).press('Enter')
    await expect(page.getByText(/What a hard computer would do/)).toBeVisible()
    await expect(hints).not.toBeChecked()
  })
})
