import { expect, test } from '@playwright/test'

test.describe('PWA install experience', () => {
  test('serves a valid manifest with install identity, icons and scoped shortcuts', async ({ page }) => {
    await page.goto('./')
    const manifestLink = page.locator('link[rel="manifest"]')
    await expect(manifestLink).toHaveAttribute('href', /manifest\.webmanifest/)
    const response = await page.request.get(await manifestLink.getAttribute('href') ?? '')
    expect(response.ok()).toBeTruthy()
    const manifest = await response.json()
    expect(manifest).toMatchObject({
      id: '/monopoly/',
      name: 'Monopoly',
      short_name: 'Monopoly',
      display: 'standalone',
      orientation: 'any',
      categories: ['games'],
      start_url: '/monopoly/',
      scope: '/monopoly/',
    })
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ sizes: '512x512', type: 'image/png' }),
    ]))
    expect(manifest.shortcuts).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'New game', url: '/monopoly/?action=new-game' }),
      expect.objectContaining({ name: 'Resume game', url: '/monopoly/?action=resume-game' }),
    ]))
  })

  test('offers the Chromium install action only after beforeinstallprompt', async ({ page }) => {
    await page.addInitScript(() => {
      const installEvent = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
        prompt: () => Promise<void>
        userChoice: Promise<{ outcome: 'accepted'; platform: string }>
      }
      installEvent.prompt = async () => {}
      installEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' })
      window.addEventListener('DOMContentLoaded', () => {
        window.dispatchEvent(installEvent)
      })
    })
    await page.goto('./')
    const install = page.getByRole('button', { name: /install app/i })
    await expect(install).toBeVisible()
    await install.click()
    await expect(install).toHaveCount(0)
  })

  test('provides iOS Add to Home Screen guidance in Safari', async ({ browser }) => {
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      viewport: { width: 390, height: 844 },
    })
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4173/monopoly/')
    await expect(page.getByText(/Add Monopoly to your Home Screen/i)).toBeVisible()
    await expect(page.getByText(/Tap the Share button in Safari/i)).toBeVisible()
    await context.close()
  })

  test('declares iOS home-screen metadata and safe-area viewport support', async ({ page }) => {
    await page.goto('./')
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /icon-192\.png/)
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'black-translucent')
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)
  })

  test('does not expose the install prompt in standalone display mode', async ({ page }) => {
    await page.addInitScript(() => {
      window.matchMedia = ((query: string) => ({
        matches: query === '(display-mode: standalone)',
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as typeof window.matchMedia
    })
    await page.goto('./')
    await expect(page.locator('.pwa-install')).toHaveCount(0)
  })

  test('exposes the optional wake-lock preference during a game', async ({ page }) => {
    await page.goto('./')
    const setup = page.getByRole('button', { name: /start game/i })
    if (await setup.isVisible()) {
      await page.getByLabel(/player 1 name/i).fill('Alice')
      await page.getByLabel(/player 2 name/i).fill('Bob')
      await setup.click()
    }
    await expect(page.getByLabel(/keep screen awake during game/i)).toBeVisible()
  })
})
