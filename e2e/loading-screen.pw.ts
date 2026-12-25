import { test, expect } from './fixtures'

// Until the script has arrived the page used to be empty, for seconds on a weak connection.

test.use({ serviceWorkers: 'block' })

test('shows that the game is loading and goes away with the app', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/assets/*.js', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  const loading = page.locator('.app-loading')
  await expect(loading).toBeVisible()
  await expect(loading.locator('span').first()).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true)
  release()
  await expect(page.locator('.setup__start')).toBeVisible()
  await expect(loading).toHaveCount(0)
})
