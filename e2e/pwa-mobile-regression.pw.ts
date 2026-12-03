import { expect, test } from './fixtures'

const editions = [
  { id: 'usa', startingCash: '$1,500' },
  { id: 'europe', startingCash: '1.500 €' },
  { id: 'poland', startingCash: '1 500 zł' },
] as const

test.describe('mobile PWA game persistence', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  for (const edition of editions) {
    test(`keeps the ${edition.id} edition through language changes, reload and resume`, async ({ page }) => {
      await page.goto('/')
      await page.evaluate(() => localStorage.clear())
      await page.reload()

      await page.locator(`input[name="board-edition"][value="${edition.id}"]`).check()
      await page.getByLabel('Language').selectOption('pl')
      await page.getByLabel('Imię gracza 1').fill('Alicja')
      await page.getByLabel('Imię gracza 2').fill('Bartek')
      await page.getByRole('button', { name: 'Rozpocznij grę' }).click()

      const readSavedEdition = () => page.evaluate(() => {
        const save = localStorage.getItem('monopoly.game.save')
        return save ? JSON.parse(save).game.editionId : null
      })
      await expect.poll(readSavedEdition).toBe(edition.id)
      await expect(page.locator('.panel__players')).toContainText(edition.startingCash)

      await page.getByLabel('Język').selectOption('es')
      await expect(page.locator('html')).toHaveAttribute('lang', 'es')
      await expect.poll(readSavedEdition).toBe(edition.id)
      await page.getByLabel('Idioma').selectOption('en')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await expect.poll(readSavedEdition).toBe(edition.id)

      await page.reload()
      await expect(page.getByRole('heading', { name: 'Saved game found' })).toBeVisible()
      await page.getByRole('button', { name: 'Resume game' }).click()
      await expect.poll(readSavedEdition).toBe(edition.id)
      await expect(page.locator('.panel__players')).toContainText(edition.startingCash)
    })
  }

  test('keeps portrait gameplay scrollable and landscape gameplay within the viewport', async ({ game, page }) => {
    await game.startGame()
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport)
      await expect(page.locator('.board')).toBeVisible()
      const dimensions = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        height: document.documentElement.clientHeight,
        scrollHeight: document.documentElement.scrollHeight,
        scrollY: window.scrollY,
      }))
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width)
      expect(dimensions.scrollY).toBe(0)

      if (viewport.height > viewport.width) {
        expect(dimensions.scrollHeight).toBeGreaterThanOrEqual(dimensions.height)
        await page.locator('.game-layout__panel').scrollIntoViewIfNeeded()
        await expect(page.locator('.game-layout__panel')).toBeInViewport()
        await page.evaluate(() => window.scrollTo(0, 0))
      } else {
        expect(dimensions.scrollHeight).toBeLessThanOrEqual(dimensions.height)
      }
    }
  })
})
