import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:4173/monopoly/'
const outputDir = 'artifacts/responsive'
const viewports = [
  { name: '320', width: 320, height: 900 },
  { name: '420', width: 420, height: 900 },
  { name: '600', width: 600, height: 900 },
  { name: 'desktop', width: 1280, height: 900 },
]
const locales = {
  en: {
    language: 'Language', player1: 'Player 1 name', player2: 'Player 2 name',
    start: 'Start game', properties: 'Properties', build: 'Build house', mortgage: 'Mortgage',
  },
  pl: {
    language: 'Język', player1: 'Imię gracza 1', player2: 'Imię gracza 2',
    start: 'Rozpocznij grę', properties: 'Nieruchomości', build: 'Zbuduj dom', mortgage: 'Zastaw',
  },
  es: {
    language: 'Idioma', player1: 'Nombre del jugador 1', player2: 'Nombre del jugador 2',
    start: 'Iniciar partida', properties: 'Propiedades', build: 'Construir casa', mortgage: 'Hipotecar',
  },
}
const editions = ['usa', 'europe', 'poland']
const editionNames = {
  usa: ['Mediterranean Avenue', 'Baltic Avenue', 'Reading RR', 'St. James Place'],
  europe: ['Dublin', 'Edinburgh', 'North Station', 'Prague'],
  poland: ['Gdańsk', 'Szczecin', 'Dworzec Północny', 'Gorzów Wielkopolski'],
}

await mkdir(outputDir, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  for (const language of Object.keys(locales)) {
    const copy = locales[language]
    for (const edition of editions) {
      for (const viewport of viewports) {
        const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
        page.on('pageerror', (error) => { throw error })
        await page.addInitScript(() => {
          Object.defineProperty(window, '__MONOPOLY_E2E__', {
            configurable: false,
            enumerable: false,
            writable: false,
            value: { ownedProperties: [1, 3, 5, 32] },
          })
        })
        await page.goto(baseUrl, { waitUntil: 'networkidle' })
        await page.evaluate(() => window.localStorage.clear())
        await page.reload()
        await page.getByLabel(copy.language).selectOption(language)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.getByLabel(copy.player1).fill('Alice')
        await page.getByLabel(copy.player2).fill('Bob')
        await page.getByRole('button', { name: copy.start }).click()
        const propertiesTab = page.getByRole('tab', { name: copy.properties, exact: true })
        if (await propertiesTab.isVisible()) await propertiesTab.click()

        const cards = page.locator('.panel__property-card')
        const developed = cards.filter({ hasText: editionNames[edition][1] })
        const mortgaged = cards.filter({ hasText: editionNames[edition][3] })
        await developed.getByRole('button', { name: new RegExp(copy.build) }).click()
        await mortgaged.getByRole('button', { name: copy.mortgage, exact: true }).click()
        if (await propertiesTab.isVisible()) await propertiesTab.click()

        const dimensions = await page.locator('.panel__properties').evaluate((panel) => {
          const viewportWidth = document.documentElement.clientWidth
          const text = [...panel.querySelectorAll('.panel__property-name, .panel__property-status, .panel__property-details dt, .panel__property-details dd')]
          const buttons = [...panel.querySelectorAll('.panel__property-actions button')]
          return {
            viewportWidth,
            documentWidth: document.documentElement.scrollWidth,
            panelWidth: panel.clientWidth,
            panelScrollWidth: panel.scrollWidth,
            text: text.map((element) => ({ width: element.clientWidth, scrollWidth: element.scrollWidth })),
            buttons: buttons.map((button) => {
              const rect = button.getBoundingClientRect()
              const card = button.closest('.panel__property-card').getBoundingClientRect()
              return { visible: button.checkVisibility(), height: rect.height, left: rect.left, right: rect.right, cardLeft: card.left, cardRight: card.right }
            }),
          }
        })
        if (dimensions.documentWidth > dimensions.viewportWidth || dimensions.panelScrollWidth > dimensions.panelWidth) {
          throw new Error(`${language}/${edition}/${viewport.name}: horizontal overflow ${JSON.stringify(dimensions)}`)
        }
        if (dimensions.text.some((item) => item.scrollWidth > item.width + 1)) {
          throw new Error(`${language}/${edition}/${viewport.name}: clipped property text ${JSON.stringify(dimensions.text)}`)
        }
        if (dimensions.buttons.some((button) => !button.visible || button.height < 44 || button.left < button.cardLeft - 1 || button.right > button.cardRight + 1)) {
          throw new Error(`${language}/${edition}/${viewport.name}: clipped or undersized action button ${JSON.stringify(dimensions.buttons)}`)
        }
        await page.screenshot({
          path: `${outputDir}/property-panel-${language}-${edition}-${viewport.name}.png`,
          fullPage: true,
        })
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
}
