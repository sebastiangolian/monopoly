import { test, expect } from '@playwright/test'

test('the application shell starts and remains navigable offline after its first visit', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'allow' })
  const page = await context.newPage()

  await page.goto('http://127.0.0.1:4173/monopoly/')
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are unavailable')
    await navigator.serviceWorker.ready
  })
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()
  await page.goto('http://127.0.0.1:4173/monopoly/')
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()

  await context.close()
})
