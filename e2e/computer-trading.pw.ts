import { test, expect } from './fixtures'
import { selectors } from './selectors'
import type { Page } from '@playwright/test'

async function startHumanComputerGame(page: Page) {
  await page.goto('/')
  await page.locator('input[name="player-controller-0"][value="human"]').check()
  await page.locator('input[name="player-controller-1"][value="computer"]').check()
  // Changing a controller resets that slot to its default name, so set names afterwards.
  await selectors.textbox(page, 'Player 1 name').fill('Alice')
  await selectors.textbox(page, 'Player 2 name').fill('Bob')
  await selectors.button(page, 'Start game').click()
}

/** Player rows are on the Players tab since Stage 41; role queries skip the hidden tab panel. */
async function showPlayers(page: Page) {
  await page.getByRole('tablist', { name: 'Game panel navigation' }).getByRole('tab', { name: 'Players' }).click()
}

const locale = {
  en: { heading: 'Trade offer', accept: 'Accept trade', reject: 'Reject trade', botGives: 'Bob gives', humanGives: 'Alice gives', cash: 'Cash: $66' },
  pl: { heading: 'Oferta wymiany', accept: 'Akceptuj wymianę', reject: 'Odrzuć wymianę', botGives: 'Bob przekazuje', humanGives: 'Alice przekazuje', cash: 'Gotówka: $66' },
  es: { heading: 'Oferta de intercambio', accept: 'Aceptar intercambio', reject: 'Rechazar intercambio', botGives: 'Bob entrega', humanGives: 'Alice entrega', cash: 'Efectivo: $66' },
} as const

test.describe('human offers a trade to a computer player', () => {
  // createGame assigns zero-based player IDs: Alice=0, Bob=1.
  test.use({ e2eConfig: { propertyOwners: { 5: 0 } } })

  test('computer accepts a clearly favourable cash-for-property offer and transfers both assets', async ({ game }) => {
    const page = game.page
    await startHumanComputerGame(page)

    await page.locator('.panel__navigation-actions').getByRole('button', { name: 'Propose trade' }).click()
    await page.getByRole('radiogroup', { name: 'Trade with' }).getByRole('radio', { name: /Bob/ }).check()
    await page.getByLabel(/Cash \(available:/).fill('500')
    await page.getByLabel('Reading Railroad', { exact: true }).check()
    await selectors.button(page, 'Review and send offer').click()

    await expect(selectors.players(page)).toContainText('Alice — $1,000')
    await expect(selectors.players(page)).toContainText('Bob 🤖 (Computer · Normal) — $2,000')
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 30_000 })
    await showPlayers(page)
    const alice = selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })
    const bob = selectors.players(page).getByRole('listitem').filter({ hasText: 'Bob' })
    await expect(alice).not.toContainText('Reading Railroad')
    await expect(bob).toContainText('Reading Railroad')
    await expect(selectors.events(page)).toContainText(/accepted|accepts/i)
    await expect(selectors.events(page)).toContainText('The offer is clearly beneficial.')
  })

  test.describe('computer rejects an unfavourable offer', () => {
    // Bob owns Reading Railroad, so Alice offers only $20 to acquire it.
    test.use({ e2eConfig: { propertyOwners: { 5: 1 } } })

    test('without transferring assets or cash', async ({ game }) => {
      const page = game.page
      await startHumanComputerGame(page)

      await page.locator('.panel__navigation-actions').getByRole('button', { name: 'Propose trade' }).click()
      await page.getByRole('radiogroup', { name: 'Trade with' }).getByRole('radio', { name: /Bob/ }).check()
      await page.getByLabel(/Cash \(available:/).fill('20')
      await page.getByLabel('Reading Railroad', { exact: true }).check()
      await selectors.button(page, 'Review and send offer').click()

      await expect(selectors.players(page)).toContainText('Alice — $1,500')
      await expect(selectors.players(page)).toContainText('Bob 🤖 (Computer · Normal) — $1,500')
      await showPlayers(page)
      const alice = selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })
      const bob = selectors.players(page).getByRole('listitem').filter({ hasText: 'Bob' })
      await expect(alice).not.toContainText('Reading Railroad')
      await expect(bob).toContainText('Reading Railroad')
      await expect(selectors.events(page)).toContainText(/rejected|rejects/i)
      await expect(selectors.events(page)).toContainText('The value offered does not justify the assets given.')
    })
  })
})

test.describe('computer proposes a trade to a human player', () => {
  test.use({
    e2eConfig: {
      dice: [2, 3, 2, 4],
      // Brown group: Alice (id 0) owns Mediterranean; Bob (id 1) owns Baltic.
      propertyOwners: { 1: 0, 3: 1 },
    },
  })

  for (const language of ['en', 'pl', 'es'] as const) {
    test(`human accepts the computer's colour-group offer in ${language.toUpperCase()} on mobile`, async ({ game, page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await startHumanComputerGame(page)

      // Alice buys Reading Railroad, then Bob's deterministic roll lands on
      // Oriental Avenue. Before resolving that purchase, the bot offers cash
      // for Alice's Mediterranean Avenue to complete the brown group.
      await game.roll()
      await game.buy()
      await game.endTurn()
      await page.locator('.header__language select').selectOption(language)

      const copy = locale[language]
      const offer = selectors.dialog(page, copy.heading)
      await expect(offer).toBeVisible({ timeout: 15_000 })
      await expect(offer).toHaveAttribute('data-game-sheet', 'trade-confirmation')
      // Alice is the only person, so nobody has to hand the device over.
      await expect(offer).toContainText(copy.botGives)
      await expect(offer).toContainText('Mediterranean Avenue')
      await expect(offer).toContainText(copy.humanGives)
      await expect(offer).toContainText(copy.cash)
      const layout = await offer.evaluate((sheet) => ({
        scrolls: sheet.scrollHeight > sheet.clientHeight + 1,
        cashInView: sheet.getBoundingClientRect().top >= document.querySelector('.phone-status .panel__cash-list')!.getBoundingClientRect().bottom,
      }))
      expect(layout, 'the offer leaves the board centre in view').toEqual({ scrolls: false, cashInView: true })
      await page.screenshot({ path: `test-results/trade-offer-${language}.png` })
      await offer.getByRole('button', { name: copy.accept }).click()

      await page.locator('#mobile-tab-players').click()
      await expect(page.locator('#mobile-tab-players')).toHaveAttribute('aria-selected', 'true')
      await expect(page.locator('#mobile-players-panel')).toBeVisible()
      // Alice's exact balance proves the $66 payment was transferred. The bot
      // may immediately invest its remaining cash in houses after completing
      // the group, so assert its balance is displayed and preserve it on resume.
      await expect(selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })).toContainText(/\$1[\s,.\u00a0\u202f]?366/)
      const bob = selectors.players(page).getByRole('listitem').filter({ hasText: 'Bob' })
      await expect(selectors.turn(page)).toContainText('Alice', { timeout: 30_000 })
      const alice = selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })
      await expect(alice).not.toContainText('Mediterranean Avenue')
      await expect(bob).toContainText('Mediterranean Avenue')
      // Capture the final displayed balance while the players panel is mounted.
      // Switching to the log tab unmounts the mobile players panel.
      const bobBalance = (await bob.textContent())?.match(/\$[\d,.\u00a0\u202f]+/)?.[0]
      expect(bobBalance).toBeTruthy()
      await page.locator('#mobile-tab-log').click()
      await expect(selectors.events(page)).toContainText('Mediterranean Avenue')

      // The completed trade is part of the ordinary autosave snapshot.
      await page.reload()
      const resume = page.getByRole('button', { name: /Resume game|Wznów grę|Reanudar partida/ })
      await expect(resume).toBeVisible()
      await resume.click()
      await page.locator('#mobile-tab-players').click()
      await expect(selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })).toContainText(/\$1[\s,.\u00a0\u202f]?366/)
      const resumedBob = selectors.players(page).getByRole('listitem').filter({ hasText: 'Bob' })
      await expect(resumedBob).toContainText(bobBalance!)
      await expect(resumedBob).toContainText('Mediterranean Avenue')
    })
  }

  test('human can reject a computer proposal without changing ownership or balances', async ({ game, page }) => {
    await startHumanComputerGame(page)
    await game.roll()
    await game.buy()
    await game.endTurn()

    const offer = selectors.dialog(page, locale.en.heading)
    await expect(offer).toBeVisible({ timeout: 15_000 })
    await expect(offer).toContainText('Mediterranean Avenue')
    await offer.getByRole('button', { name: locale.en.reject }).click()

    await showPlayers(page)
    const alice = selectors.players(page).getByRole('listitem').filter({ hasText: 'Alice —' })
    const bob = selectors.players(page).getByRole('listitem').filter({ hasText: 'Bob' })
    await expect(alice).toContainText('Mediterranean Avenue')
    await expect(bob).not.toContainText('Mediterranean Avenue')
    await expect(selectors.players(page)).toContainText('Alice — $1,300')
    await expect(selectors.players(page)).toContainText('Bob 🤖 (Computer · Normal) — $1,400')
    await expect(selectors.turn(page)).toContainText('Alice', { timeout: 30_000 })
    await expect(selectors.events(page)).toContainText(/rejected|declined/i)
  })
})
