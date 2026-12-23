import { test, expect } from './fixtures'
import { selectors } from './selectors'

const locales = [
  { code: 'en', computer: 'Computer', easy: 'Easy', hard: 'Hard', language: 'Language', resume: 'Resume game' },
  { code: 'pl', computer: 'Komputer', easy: 'Łatwy', hard: 'Trudny', language: 'Język', resume: 'Wznów grę' },
  { code: 'es', computer: 'Ordenador', easy: 'Fácil', hard: 'Difícil', language: 'Idioma', resume: 'Reanudar partida' },
] as const

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test.describe(`computer difficulty setup and persistence on ${viewport.name}`, () => {
    test.use({ viewport, e2eConfig: { dice: [2, 3, 1, 2, 2, 3] } })

    test('starts with independent Easy and Hard bots, localizes the Players panel, and restores both difficulties after reload', async ({ page, game }) => {
      await game.page.goto('/')
      for (let added = 2; added < 3; added++) await page.getByRole('button', { name: 'Add player' }).click()
      await page.locator('input[name="player-controller-1"][value="computer"]').check()
      await page.locator('input[name="player-controller-2"][value="computer"]').check()

      await expect(page.getByLabel('Computer 2 difficulty')).toHaveValue('normal')
      await expect(page.getByLabel('Computer 3 difficulty')).toHaveValue('normal')
      await page.getByLabel('Computer 2 difficulty').selectOption('easy')
      await page.getByLabel('Computer 3 difficulty').selectOption('hard')

      await selectors.textbox(page, 'Player 1 name').fill('Alice')
      await selectors.button(page, 'Start game').click()

      const playersTab = page.locator('#mobile-tab-players')
      if (await playersTab.isVisible()) await playersTab.click()
      const players = selectors.players(page)
      await expect(players).toContainText('Computer 2')
      await expect(players).toContainText('Computer 3')

      // The language select is labelled in the language shown before the switch.
      let languageLabel = 'Language'
      for (const locale of locales) {
        await page.getByLabel(languageLabel, { exact: true }).selectOption(locale.code)
        languageLabel = locale.language
        await expect(players).toContainText(`${locale.computer} · ${locale.easy}`)
        await expect(players).toContainText(`${locale.computer} · ${locale.hard}`)
      }

      // Autosave is exercised by reloading the real app, not by injecting state.
      await page.reload()
      await expect(page.getByRole('heading', { name: /Saved game found|Zapisana gra|Partida guardada encontrada/i })).toBeVisible()
      await page.getByRole('button', { name: /Resume game|Wznów grę|Reanudar partida/i }).click()

      if (await playersTab.isVisible()) await playersTab.click()
      await expect(selectors.players(page)).toContainText(`${locales[2].computer} · ${locales[2].easy}`)
      await expect(selectors.players(page)).toContainText(`${locales[2].computer} · ${locales[2].hard}`)
      // On a phone the turn is on the Game tab, hidden while the Players tab is open.
      const gameTab = page.locator('#mobile-tab-game')
      if (await gameTab.isVisible()) await gameTab.click()
      await expect(page.locator('.panel__turn:visible, .phone-status__turn:visible')).toHaveCount(1)
    })
  })
}
