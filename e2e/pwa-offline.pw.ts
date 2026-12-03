import { test, expect } from './fixtures'

test('the saved game resumes and remains playable after an offline reload on mobile', async ({ game, page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://127.0.0.1:4173/monopoly/')
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are unavailable')
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)

  await game.startGame({ players: ['Alice', 'Bob'] })
  await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const save = localStorage.getItem('monopoly.game.save')
    return save ? JSON.parse(save).game.players?.length : 0
  })).toBe(2)

  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Saved game found' })).toBeVisible()
  await page.getByRole('button', { name: 'Resume game' }).click()
  await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible()
  await expect(page.locator('.panel__players')).toContainText('Alice')
  await expect(page.locator('.panel__players')).toContainText('Bob')

  await page.getByRole('button', { name: 'Roll dice' }).click()
  await expect.poll(() => page.evaluate(() => {
    const save = localStorage.getItem('monopoly.game.save')
    return save ? JSON.parse(save).game.events?.length : 0
  })).toBeGreaterThan(1)

  await page.context().setOffline(false)
})
