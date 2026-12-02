import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:4173'
const outputDir = 'artifacts/responsive'
const viewports = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 900 },
]

await mkdir(outputDir, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
    page.on('pageerror', (error) => { throw error })

    await page.goto(baseUrl, { waitUntil: 'networkidle' })
    await page.getByLabel('Language').selectOption('pl')
    await page.getByRole('heading', { name: 'Nowa gra' }).waitFor()
    await page.screenshot({ path: outputDir + '/' + viewport.name + '-setup.png', fullPage: true })

    await page.getByRole('button', { name: 'Rozpocznij grę' }).click()
    await page.getByRole('group', { name: 'Plansza Monopoly z 40 polami ułożonymi zgodnie z ruchem wskazówek zegara' }).waitFor()
    await page.screenshot({ path: outputDir + '/' + viewport.name + '-game.png', fullPage: true })

    await page.getByRole('button', { name: 'Pokaż szczegóły: Mediterranean Avenue' }).click()
    await page.getByRole('dialog').waitFor()
    await page.screenshot({ path: outputDir + '/' + viewport.name + '-property-dialog.png', fullPage: true })

    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
    }))
    if (dimensions.documentWidth > dimensions.viewportWidth || dimensions.bodyWidth > dimensions.viewportWidth) {
      throw new Error(viewport.name + ': horizontal overflow ' + JSON.stringify(dimensions))
    }

    await page.getByRole('button', { name: 'Zamknij szczegóły nieruchomości' }).click()
    await page.close()
  }
} finally {
  await browser.close()
}
