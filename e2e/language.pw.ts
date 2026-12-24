import { expect, test, type Page } from '@playwright/test'

const languages = {
  en: {
    setup: 'New game', start: 'Start game', roll: 'Roll dice', buy: 'Buy',
    endTurn: 'End turn', card: 'Advance to GO. Collect $200.',
    board: 'Monopoly board with 40 spaces arranged clockwise',
    player1Label: 'Player 1 name', player2Label: 'Player 2 name',
    player1: 'Alice', player2: 'Bob', purchaseLog: 'bought', cardLog: 'drew',
    languageLabel: 'Language',
  },
  pl: {
    setup: 'Nowa gra', start: 'Rozpocznij grę', roll: 'Rzuć kośćmi', buy: 'Kup nieruchomość',
    endTurn: 'Zakończ turę', card: 'Przejdź na START. Pobierz $200.',
    board: 'Plansza Monopoly z 40 polami ułożonymi zgodnie z ruchem wskazówek zegara',
    player1Label: 'Imię gracza 1', player2Label: 'Imię gracza 2',
    player1: 'Alicja', player2: 'Bartek', purchaseLog: 'kupuje', cardLog: 'dobiera kartę',
    languageLabel: 'Język',
  },
  es: {
    setup: 'Nueva partida', start: 'Iniciar partida', roll: 'Tirar los dados', buy: 'Comprar propiedad',
    endTurn: 'Terminar turno', card: 'Avanza hasta la SALIDA. Cobra $200.',
    board: 'Tablero de Monopoly con 40 casillas en sentido horario',
    player1Label: 'Nombre del jugador 1', player2Label: 'Nombre del jugador 2',
    player1: 'Alicia', player2: 'Beatriz', purchaseLog: 'compra', cardLog: 'roba',
    languageLabel: 'Idioma',
  },
} as const

type Language = keyof typeof languages

async function prepareGame(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, '__MONOPOLY_E2E__', {
      configurable: false,
      enumerable: false,
      writable: false,
      value: {
        dice: [1, 2, 3, 4],
        cardOrder: {
          chance: Array.from({ length: 16 }, (_, index) => index),
          communityChest: Array.from({ length: 16 }, (_, index) => index),
        },
      },
    })
  })
}

for (const language of ['en', 'pl', 'es'] as const) {
  test(`complete ${language.toUpperCase()} gameplay, translated log and saved state`, async ({ page }) => {
    const copy = languages[language]
    await prepareGame(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/')
    await page.evaluate(() => window.localStorage.clear())
    await page.reload()

    await page.getByLabel('Language').selectOption(language)
    await expect(page.locator('html')).toHaveAttribute('lang', language)
    await expect(page.getByRole('heading', { name: copy.setup })).toBeVisible()
    await page.getByRole('textbox', { name: copy.player1Label }).fill(copy.player1)
    await page.getByRole('textbox', { name: copy.player2Label }).fill(copy.player2)
    await page.getByRole('button', { name: copy.start }).click()
    await expect(page.getByRole('group', { name: copy.board })).toBeVisible()

    await page.getByRole('button', { name: copy.roll }).click()
    const movingToken = page.locator('.token--moving')
    await expect(movingToken).toHaveCount(1, { timeout: 5_000 })
    await expect(movingToken).toHaveCount(0, { timeout: 10_000 })
    const purchase = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: copy.buy }) })
    await expect(purchase).toBeVisible()
    await purchase.getByRole('button', { name: new RegExp(copy.buy) }).click()
    await expect(page.locator('.panel__players')).toContainText(copy.player1)
    await expect(page.locator('.panel__properties')).toContainText('Baltic Avenue')
    await expect(page.locator('.game-log__entries')).toContainText(copy.purchaseLog)

    // A locale change must not alter the player roster, purchased property or balances.
    const readBalances = () => page.locator('.panel__players > li').evaluateAll(rows => rows.map(row => row.textContent?.match(/— \$([\d.,\u00a0\u202f]+)/)?.[1].replace(/\D/g, '') ?? ''))
    const balancesBeforeSwitch = await readBalances()
    const nextLanguage: Language = language === 'en' ? 'pl' : language === 'pl' ? 'es' : 'pl'
    await page.getByLabel(copy.languageLabel).selectOption(nextLanguage)
    await expect(page.locator('html')).toHaveAttribute('lang', nextLanguage)
    await expect(page.locator('.panel__players')).toContainText(copy.player1)
    await expect(page.locator('.panel__players')).toContainText(copy.player2)
    await expect(page.locator('.panel__properties')).toContainText('Baltic Avenue')
    expect(await readBalances()).toEqual(balancesBeforeSwitch)

    await page.getByLabel(languages[nextLanguage].languageLabel).selectOption(language)
    await expect(page.locator('html')).toHaveAttribute('lang', language)
    await page.getByRole('button', { name: copy.endTurn }).click()
    await page.getByRole('button', { name: copy.roll }).click()
    await expect(movingToken).toHaveCount(1, { timeout: 5_000 })
    await expect(movingToken).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('.card-draw__text')).toHaveText(copy.card)
    await expect(page.locator('.game-log__entries')).toContainText(copy.cardLog)
    await expect(page.locator('.game-log__entries')).toContainText(copy.card)

    await page.reload()
    await expect(page.getByRole('button', { name: language === 'pl' ? 'Wznów grę' : language === 'es' ? 'Reanudar partida' : 'Resume game' })).toBeVisible()
    await page.getByRole('button', { name: language === 'pl' ? 'Wznów grę' : language === 'es' ? 'Reanudar partida' : 'Resume game' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', language)
    await expect(page.locator('.panel__players > li').filter({ hasText: copy.player1 })).toContainText('Baltic Avenue')
    await expect(page.locator('.card-draw__text')).toHaveText(copy.card)
    await expect(page.locator('.game-log__entries')).toContainText(copy.card)
  })
}

test('English, Polish and Spanish game layouts fit mobile, tablet and desktop viewports', async ({ page }) => {
  await prepareGame(page)
  for (const language of ['en', 'pl', 'es'] as const) {
    const copy = languages[language]
    await page.goto('/')
    await page.evaluate(() => window.localStorage.clear())
    await page.reload()
    await page.getByLabel('Language').selectOption(language)
    await page.getByRole('textbox', { name: copy.player1Label }).fill(copy.player1)
    await page.getByRole('textbox', { name: copy.player2Label }).fill(copy.player2)
    await page.getByRole('button', { name: copy.start }).click()
    await expect(page.getByRole('group', { name: copy.board })).toBeVisible()

    for (const viewport of [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1024, height: 1366 },
      { width: 1440, height: 1000 },
    ]) {
      await page.setViewportSize(viewport)
      await expect(page.getByRole('group', { name: copy.board })).toBeVisible()
      // On a phone the language is in the Settings menu, which stays mounted while closed.
      await expect(page.locator(viewport.width < 900 ? '.header__settings-button' : '.header__language select')).toBeVisible()
      await expect(page.locator('.header__language select')).toHaveAttribute('aria-label', copy.languageLabel)
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }))
      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport)
    }
  }
})
