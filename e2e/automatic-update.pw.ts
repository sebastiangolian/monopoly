import { createServer } from 'node:http'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'
import { test, expect } from '@playwright/test'

const basePath = '/monopoly/'
const contentTypes: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}

test('automatically switches from build A to build B and removes obsolete precaches', async ({ browser }) => {
  const tempDir = await mkdtemp(resolve(tmpdir(), 'monopoly-pwa-update-'))
  const buildA = resolve(tempDir, 'build-a')
  const buildB = resolve(tempDir, 'build-b')
  await cp(resolve(process.cwd(), 'dist'), buildA, { recursive: true })
  await cp(buildA, buildB, { recursive: true })

  const buildBHtml = await readFile(resolve(buildB, 'index.html'), 'utf8')
  await writeFile(
    resolve(buildB, 'index.html'),
    buildBHtml.replace('</head>', '<meta name="e2e-build" content="B"></head>'),
  )
  const workerB = await readFile(resolve(buildB, 'sw.js'), 'utf8')
  await writeFile(resolve(buildB, 'sw.js'), `${workerB}\n// e2e build B\n`)

  let activeBuild = buildA
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
      const relativePath = pathname.startsWith(basePath)
        ? pathname.slice(basePath.length)
        : ''
      const requestedPath = resolve(activeBuild, relativePath || 'index.html')
      if (requestedPath !== activeBuild && !requestedPath.startsWith(activeBuild + sep)) {
        response.writeHead(400).end()
        return
      }
      let filePath = requestedPath
      try {
        const file = await readFile(filePath)
        response.writeHead(200, {
          'Content-Type': contentTypes[resolve(filePath).slice(resolve(filePath).lastIndexOf('.'))] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        })
        response.end(file)
      } catch {
        if (pathname === basePath || pathname === basePath.slice(0, -1)) {
          filePath = resolve(activeBuild, 'index.html')
          response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
          response.end(await readFile(filePath))
        } else {
          response.writeHead(404).end()
        }
      }
    } catch {
      response.writeHead(500).end()
    }
  })
  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Could not start update test server')

  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.goto(`http://127.0.0.1:${address.port}${basePath}`)
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await page.evaluate(() => localStorage.setItem('pwa-update-e2e', 'game-progress-preserved'))
    await expect.poll(() => page.evaluate(() => caches.keys())).toContain(
      await page.evaluate(async () => (await caches.keys()).find((key) => key.startsWith('workbox-precache-')) ?? ''),
    )

    activeBuild = buildB
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) throw new Error('Service worker registration is missing')
      await registration.update()
    })

    await expect(page.locator('meta[name="e2e-build"][content="B"]')).toHaveCount(1, { timeout: 20_000 })
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pwa-update-e2e'))).toBe(
      'game-progress-preserved',
    )
    await expect.poll(async () => {
      const keys = await page.evaluate(() => caches.keys())
      return keys.length > 0 && keys.every((key) => key.startsWith('workbox-precache-')) &&
        keys.length === 1
    }).toBe(true)
  } finally {
    await context.close()
    await new Promise<void>((resolveClose, reject) =>
      server.close((error) => error ? reject(error) : resolveClose()),
    )
    await rm(tempDir, { recursive: true, force: true })
  }
})
