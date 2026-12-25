import { test, expect } from './fixtures'

test.use({ viewport: { width: 390, height: 740 } })

test('computers play at once without an error', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => localStorage.setItem('monopoly-computer-turn-speed', 'instant'))
  await page.goto('/')
  await page.locator('.setup__start').click()
  await expect(page.locator('.board')).toBeVisible()
  const farEnough = () => page.evaluate(() => {
    const { game } = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    return game.phase === 'gameOver' || game.events.length > 350
  })
  // Nobody at the table is a person, so nothing stops them.
  await page.goto('icon.svg')
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('monopoly.game.save')!)
    for (const player of save.game.players) Object.assign(player, { controller: 'computer', difficulty: 'hard' })
    localStorage.setItem('monopoly.game.save', JSON.stringify(save))
  })
  // The error came in about every second game.
  const start = await page.evaluate(() => localStorage.getItem('monopoly.game.save')!)
  for (let game = 0; game < 4; game++) {
    await page.goto('icon.svg')
    await page.evaluate((save) => localStorage.setItem('monopoly.game.save', save), start)
    await page.goto('./')
    await page.locator('.setup--saved .setup__start').click()
    await expect.poll(farEnough, { timeout: 20_000 }).toBe(true)
  }
  expect(errors).toEqual([])
})
