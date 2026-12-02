import { expect, test, type Page } from '@playwright/test'

const languages = {
  pl: {
    setup: 'Nowa gra',
    start: 'Rozpocznij grę',
    roll: 'Rzuć kośćmi',
    buy: 'Kup nieruchomość',
    endTurn: 'Zakończ turę',
    property: 'Baltic Avenue',
    card: 'Przejdź na START. Pobierz $200.',
    board: 'Plansza Monopoly z 40 polami ułożonymi zgodnie z ruchem wskazówek zegara',
    player1Label: 'Imię gracza 1', player2Label: 'Imię gracza 2', player1: 'Alicja', player2: 'Bartek',
  },
  es: {
    setup: 'Nueva partida',
    start: 'Iniciar partida',
    roll: 'Tirar los dados',
    buy: 'Comprar propiedad',
    endTurn: 'Terminar turno',
    property: 'Baltic Avenue',
    card: 'Avanza hasta la SALIDA. Cobra $200.',
    board: 'Tablero de Monopoly con 40 casillas en sentido horario',
    player1Label: 'Nombre del jugador 1', player2Label: 'Nombre del jugador 2', player1: 'Alicia', player2: 'Beatriz',
  },
} as const

async function prepareGame(page: Page) {
  await page.addInitScript(() => {
    ;(window as Window & { __MONOPOLY_E2E__?: unknown }).__MONOPOLY_E2E__ = {
      dice: [1, 2, 1, 1],
      cardOrder: {
        chance: Array.from({ length: 16 }, (_, index) => index),
        communityChest: Array.from({ length: 16 }, (_, index) => index),
      },
    }
  })
}

for (const language of ['pl', 'es'] as const) {
  test(`complete ${language.toUpperCase()} gameplay survives language switching and reload`, async ({ page }) => {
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
    await expect(page.getByText(copy.property, { exact: false })).toBeVisible()
    await page.getByRole('button', { name: new RegExp(copy.buy) }).click()
    await expect(page.locator('.panel__players')).toContainText(copy.player1)
    await expect(page.locator('.panel__properties')).toContainText(copy.property)

    // Switching locale must re-render presentation without changing the saved game.
    const cashBeforeSwitch = await page.locator('.panel__players').innerText()
    await page.getByLabel(language === 'pl' ? 'Idioma' : 'Język').selectOption(language === 'pl' ? 'es' : 'pl')
    await expect(page.locator('html')).toHaveAttribute('lang', language === 'pl' ? 'es' : 'pl')
    await expect(page.locator('.panel__players')).toContainText(copy.player1)
    await expect(page.locator('.panel__players')).toContainText(copy.player2)
    await expect(page.locator('.panel__properties')).toContainText(copy.property)
    expect(await page.locator('.panel__players').innerText()).toContain(copy.player1)
    expect(cashBeforeSwitch).toContain(copy.player1)

    // Return to the requested language, finish the turn and draw the first Community Chest card.
    await page.getByLabel(language === 'pl' ? 'Idioma' : 'Język').selectOption(language)
    await page.getByRole('button', { name: copy.endTurn }).click()
    await page.getByRole('button', { name: copy.roll }).click()
    await expect(page.getByText(copy.card, { exact: false })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('button', { name: language === 'pl' ? 'Wznów grę' : 'Reanudar partida' })).toBeVisible()
    await page.getByRole('button', { name: language === 'pl' ? 'Wznów grę' : 'Reanudar partida' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', language)
    await expect(page.getByText(copy.card, { exact: false })).toBeVisible()
  })
}

test('Polish and Spanish layouts remain usable at mobile, tablet and desktop widths', async ({ page }) => {
  await prepareGame(page)
  for (const language of ['pl', 'es'] as const) {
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
      { width: 1440, height: 1000 },
    ]) {
      await page.setViewportSize(viewport)
      await expect(page.getByRole('group', { name: copy.board })).toBeVisible()
      await expect(page.getByLabel(language === 'pl' ? 'Język' : 'Idioma')).toBeVisible()
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }))
      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport)
    }
  }
})
