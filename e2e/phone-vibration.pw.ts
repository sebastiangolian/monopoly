import { test, expect } from './fixtures'

// Android phones tick for the dice, payments and a new turn; the switch in Settings is remembered.

test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3, 1, 3] } })

test('ticks can be switched off for good', async ({ game, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const ticks: number[][] = []
    Object.defineProperty(window, '__ticks', { value: ticks })
    navigator.vibrate = (pattern) => { ticks.push(Array.isArray(pattern) ? [...pattern] : [pattern as number]); return true }
  })
  const ticks = () => page.evaluate(() => (window as unknown as { __ticks: number[][] }).__ticks.length)
  await game.startGame()
  expect(await ticks(), 'a new game is quiet').toBe(0)
  const action = page.locator('.mobile-action-bar__actions > button').first()
  await action.tap()
  await expect.poll(ticks, 'the dice and the tax').toBe(2)
  await action.tap()
  await expect.poll(ticks, 'the next turn').toBe(3)

  await page.locator('.header__settings-button').tap()
  await page.getByLabel('Vibrate').uncheck()
  await page.keyboard.press('Escape')
  await action.tap()
  await expect(page.locator('.game-notification')).toContainText('in income tax')
  expect(await ticks()).toBe(3)

  await page.reload()
  await page.getByRole('button', { name: 'Resume game' }).tap()
  await page.locator('.header__settings-button').tap()
  await expect(page.getByLabel('Vibrate')).not.toBeChecked()
})
