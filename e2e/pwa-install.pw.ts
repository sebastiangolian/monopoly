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
    expect(manifest.screenshots).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: 'screenshots/monopoly-narrow.png', sizes: '390x844', form_factor: 'narrow', type: 'image/png' }),
      expect.objectContaining({ src: 'screenshots/monopoly-wide.png', sizes: '1280x900', form_factor: 'wide', type: 'image/png' }),
    ]))
    expect(manifest.shortcuts).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'New game', url: '/monopoly/?action=new-game' }),
      expect.objectContaining({ name: 'Resume game', url: '/monopoly/?action=resume-game' }),
    ]))
  })

  test('does not render an in-app install banner on setup or game screens in any language', async ({ page }) => {
    await page.goto('./')

    const languageSelector = page.locator('header select')
    const installUi = page.getByRole('button', { name: /install app|zainstaluj aplikację|instalar aplicación/i })
    const installCopy = page.getByText(/install monopoly on this device|zainstaluj monopoly na tym urządzeniu|instala monopoly en este dispositivo/i)

    for (const language of ['en', 'pl', 'es']) {
      await languageSelector.selectOption(language)
      await expect(installUi).toHaveCount(0)
      await expect(installCopy).toHaveCount(0)

      await page.evaluate(() => {
        const installEvent = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
          prompt: () => Promise<void>
          userChoice: Promise<{ outcome: 'accepted'; platform: string }>
        }
        installEvent.prompt = async () => {}
        installEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' })
        window.dispatchEvent(installEvent)
      })
      await expect(installUi).toHaveCount(0)
      await expect(installCopy).toHaveCount(0)
    }

    await languageSelector.selectOption('en')
    await page.locator('input[aria-label="Player 1 name"]').fill('Alice')
    await page.locator('input[aria-label="Player 2 name"]').fill('Bob')
    await page.getByRole('button', { name: /start game/i }).click()

    for (const language of ['en', 'pl', 'es']) {
      await page.locator('header select').selectOption(language)
      await expect(installUi).toHaveCount(0)
      await expect(installCopy).toHaveCount(0)
    }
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

  test('requests Screen Wake Lock only after the player opts in during a game', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, '__wakeLockRequests', { value: 0, writable: true })
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: async () => {
            ;(window as Window & { __wakeLockRequests: number }).__wakeLockRequests += 1
            return {
              released: false,
              addEventListener: () => {},
              release: async () => {},
            }
          },
        },
      })
    })
    await page.goto('./')
    const setup = page.getByRole('button', { name: /start game/i })
    if (await setup.isVisible()) {
      await page.getByLabel(/player 1 name/i).fill('Alice')
      await page.getByLabel(/player 2 name/i).fill('Bob')
      await setup.click()
    }
    // Stage 53: the preference lives in the header's Settings menu.
    await page.getByRole('button', { name: /settings/i }).click()
    const preference = page.getByLabel(/keep screen awake during game/i)
    await expect(preference).toBeVisible()
    await expect(preference).toBeEnabled()
    await preference.check()
    await expect.poll(() => page.evaluate(() => (window as Window & { __wakeLockRequests: number }).__wakeLockRequests)).toBeGreaterThan(0)
  })
})
