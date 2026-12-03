import { createServer, type Server } from 'node:http'
import { expect, test } from '@playwright/test'

let server: Server | undefined

test.afterEach(async () => {
  if (!server) return
  await new Promise<void>((resolve, reject) => {
    server?.close((error) => error ? reject(error) : resolve())
  })
  server = undefined
})

test('switches from build A to build B at the same URL and removes obsolete precaches', async ({ browser }) => {
  let deployedBuild = 'A'
  server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname

    if (path === '/monopoly/sw.js') {
      response.writeHead(200, {
        'Content-Type': 'application/javascript',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Service-Worker-Allowed': '/monopoly/',
      })
      response.end(`
        const BUILD = ${JSON.stringify(deployedBuild)}
        const CACHE_PREFIX = 'monopoly-precache-'
        self.addEventListener('install', (event) => {
          event.waitUntil((async () => {
            const cache = await caches.open(CACHE_PREFIX + BUILD)
            await cache.add('/monopoly/build.txt')
            await self.skipWaiting()
          })())
        })
        self.addEventListener('activate', (event) => {
          event.waitUntil((async () => {
            const keys = await caches.keys()
            await Promise.all(keys
              .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_PREFIX + BUILD)
              .map((key) => caches.delete(key)))
            await self.clients.claim()
          })())
        })
      `)
      return
    }

    if (path === '/monopoly/build.txt') {
      response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' })
      response.end(deployedBuild)
      return
    }

    if (path === '/monopoly/' || path === '/monopoly/index.html') {
      response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
      response.end(`
        <!doctype html>
        <html><body>
          <main><output id="build">loading</output></main>
          <script>
            let hadController = Boolean(navigator.serviceWorker.controller)
            navigator.serviceWorker.addEventListener('controllerchange', () => {
              if (hadController) location.reload()
              hadController = true
            })
            async function start() {
              const registration = await navigator.serviceWorker.register('/monopoly/sw.js', {
                scope: '/monopoly/',
                updateViaCache: 'none'
              })
              async function showBuild() {
                const response = await fetch('/monopoly/build.txt')
                document.querySelector('#build').textContent = await response.text()
              }
              await showBuild()
              document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') void registration.update()
              })
            }
            void start()
          </script>
        </body></html>
      `)
      return
    }

    response.writeHead(404)
    response.end('Not found')
  })

  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port')

  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const url = `http://127.0.0.1:${address.port}/monopoly/`

    await page.goto(url)
    await expect(page.locator('#build')).toHaveText('A')
    await page.evaluate(() => localStorage.setItem('monopoly.game.save', 'preserve-across-worker-update'))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

    const initialCaches = await page.evaluate(() => caches.keys())
    expect(initialCaches).toContain('monopoly-precache-A')

    // Simulate deployment B at the exact same origin and URL without clearing
    // cookies, CacheStorage, IndexedDB, localStorage or the service-worker registration.
    deployedBuild = 'B'
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await expect(page.locator('#build')).toHaveText('B', { timeout: 15_000 })
    await expect.poll(() => page.evaluate(async () => {
      const keys = await caches.keys()
      return keys.filter((key) => key.startsWith('monopoly-precache-'))
    })).toEqual(['monopoly-precache-B'])
    await expect(page).toHaveURL(url)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('monopoly.game.save'))).toBe('preserve-across-worker-update')
  } finally {
    await context.close()
  }
})
