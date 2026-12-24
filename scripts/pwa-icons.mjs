// node scripts/pwa-icons.mjs  Draws the PNG icons from the SVG files; run it after changing them.
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const icons = [
  { source: 'icon.svg', target: 'icon-192.png', size: 192 },
  { source: 'icon.svg', target: 'icon-512.png', size: 512 },
  { source: 'icon-maskable.svg', target: 'icon-maskable-512.png', size: 512 },
]

const browser = await chromium.launch()
try {
  for (const { source, target, size } of icons) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${await readFile(`public/${source}`, 'utf8')}`)
    await page.screenshot({ path: `public/${target}` })
    await page.close()
  }
} finally {
  await browser.close()
}
