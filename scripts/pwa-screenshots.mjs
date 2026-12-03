import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173/monopoly/'
const outputDir = 'public/screenshots'
const viewports = [
  { name: 'monopoly-narrow', width: 390, height: 844 },
  { name: 'monopoly-wide', width: 1280, height: 900 },
]

await mkdir(outputDir, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
    })
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error))

    await page.goto(baseUrl, { waitUntil: 'networkidle' })
    await page.getByLabel('Language').selectOption('pl')
    await page.getByRole('heading', { name: 'Nowa gra' }).waitFor()
    await page.getByRole('button', { name: 'Rozpocznij grę' }).click()
    await page.getByRole('group', {
      name: 'Plansza Monopoly z 40 polami ułożonymi zgodnie z ruchem wskazówek zegara',
    }).waitFor()
    await page.screenshot({
      path: `${outputDir}/${viewport.name}.png`,
      fullPage: false,
      animations: 'disabled',
    })

    if (pageErrors.length) {
      throw new Error(`${viewport.name}: ${pageErrors.map((error) => error.message).join('; ')}`)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
