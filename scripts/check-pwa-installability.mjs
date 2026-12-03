import { chromium } from '@playwright/test'

const baseUrl = 'http://127.0.0.1:4173/monopoly/'
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

try {
  const response = await page.goto(baseUrl, { waitUntil: 'networkidle' })
  if (!response?.ok()) throw new Error(`Application returned HTTP ${response?.status() ?? 'no response'}`)

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href')
  if (!manifestHref) throw new Error('Missing link[rel="manifest"]')

  const manifestResponse = await page.request.get(new URL(manifestHref, baseUrl).toString())
  if (!manifestResponse.ok()) throw new Error(`Manifest request failed: HTTP ${manifestResponse.status()}`)
  const manifest = await manifestResponse.json()

  const required = [
    ['name', manifest.name === 'Monopoly'],
    ['start_url', typeof manifest.start_url === 'string' && manifest.start_url.startsWith('/monopoly/')],
    ['scope', typeof manifest.scope === 'string' && manifest.scope.startsWith('/monopoly/')],
    ['display', manifest.display === 'standalone' || manifest.display === 'fullscreen' || manifest.display === 'minimal-ui'],
  ]
  const failures = required.filter(([, passed]) => !passed).map(([field]) => `manifest ${field}`)

  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons?.find((item) => item.sizes === size && item.type === 'image/png')
    if (!icon) {
      failures.push(`manifest icon ${size}`)
      continue
    }
    const iconResponse = await page.request.get(new URL(icon.src, manifestResponse.url()).toString())
    if (!iconResponse.ok() || !iconResponse.headers()['content-type']?.includes('image/png')) {
      failures.push(`loadable PNG icon ${size}`)
    }
  }

  const workerAvailable = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return false
    try {
      const registration = await navigator.serviceWorker.ready
      return Boolean(registration.active)
    } catch {
      return false
    }
  })
  if (!workerAvailable) failures.push('active Service Worker in secure context')

  await page.reload({ waitUntil: 'networkidle' })
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker?.controller))
  if (!controlled) failures.push('page controlled by Service Worker after reload')

  if (failures.length) {
    throw new Error(`PWA installability checks failed:\\n- ${failures.join('\\n- ')}`)
  }

  console.log('PWA installability checks passed: manifest, standalone display, 192/512 PNG icons, secure-context active Service Worker and controlled reload.')
} finally {
  await browser.close()
}
