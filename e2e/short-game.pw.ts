import { test, expect } from './fixtures'
import { houseRuleTexts } from '../src/i18n/houseRules'

const act = '.mobile-action-bar__actions > button'

for (const [width, height, locale] of [[390, 740, 'pl'], [360, 640, 'es'], [844, 390, 'pl'], [1280, 800, 'en']] as const) {
  test.describe(`${width}x${height} ${locale}`, () => {
    const t = houseRuleTexts[locale]
    // Ann cannot pay the Income Tax.
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, e2eConfig: { dice: [1, 3], playerCash: [10, 900, 700] } })

    test('everyone starts with four spaces and the first bankruptcy ends the game', async ({ game, page }) => {
      void game
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
      await page.goto('/')
      await page.locator('.setup__add-player').click()
      const rules = page.locator('.setup__house-rules')
      await rules.locator('summary').click()
      for (const rule of ['dealtSpaces', 'firstBankruptcy'] as const) await rules.getByRole('checkbox', { name: t.rules[rule].title }).check()
      await expect(page.locator('.setup__length-hint')).toHaveText(t.untilBankruptcy)
      await page.locator('.setup__start').click()

      await expect(page.locator('.board .space--owned')).toHaveCount(12)
      await expect(page.locator('.phone-status__event')).not.toContainText('Avenue')
      await expect(page.locator('.game-log__entries')).toContainText(/Mediterranean Avenue, .*, .*, /)

      await page.locator(act).first().click()
      await page.locator('[data-game-sheet="debt"] button').last().click()
      const question = page.getByRole('alertdialog')
      await question.getByRole('button').first().click()
      const over = page.locator('.panel__game-over')
      await expect(over.locator('.panel__round-limit-reached')).toHaveText(t.endedByBankruptcy)
      await expect(over.locator('.panel__standings').first().locator('tbody tr')).toHaveCount(3)
      await expect(over.locator('.is-winner')).toHaveCount(1)
    })
  })
}
