import { test, expect } from './fixtures'

const locales = {
  en: {
    language: 'Language', player1: 'Player 1 name', player2: 'Player 2 name',
    start: 'Start game', propertiesTab: 'Properties', buildHouse: 'Build house',
    mortgage: 'Mortgage',
    names: {
      usa: ['Mediterranean Avenue', 'Baltic Avenue', 'Reading RR', 'St. James Place'],
      europe: ['Dublin', 'Edinburgh', 'North Station', 'Prague'],
      poland: ['Gdańsk', 'Szczecin', 'Dworzec Północny', 'Gorzów Wielkopolski'],
    },
  },
  pl: {
    language: 'Język', player1: 'Imię gracza 1', player2: 'Imię gracza 2',
    start: 'Rozpocznij grę', propertiesTab: 'Nieruchomości', buildHouse: 'Zbuduj dom',
    mortgage: 'Zastaw',
    names: {
      usa: ['Mediterranean Avenue', 'Baltic Avenue', 'Reading RR', 'St. James Place'],
      europe: ['Dublin', 'Edinburgh', 'North Station', 'Prague'],
      poland: ['Gdańsk', 'Szczecin', 'Dworzec Północny', 'Gorzów Wielkopolski'],
    },
  },
  es: {
    language: 'Idioma', player1: 'Nombre del jugador 1', player2: 'Nombre del jugador 2',
    start: 'Iniciar partida', propertiesTab: 'Propiedades', buildHouse: 'Construir casa',
    mortgage: 'Hipotecar',
    names: {
      usa: ['Mediterranean Avenue', 'Baltic Avenue', 'Reading RR', 'St. James Place'],
      europe: ['Dublin', 'Edinburgh', 'North Station', 'Prague'],
      poland: ['Gdańsk', 'Szczecin', 'Dworzec Północny', 'Gorzów Wielkopolski'],
    },
  },
} as const

const viewports = [
  { name: '320', width: 320, height: 900 },
  { name: '420', width: 420, height: 900 },
  { name: '600', width: 600, height: 900 },
  { name: 'desktop', width: 1280, height: 900 },
] as const

for (const language of ['en', 'pl', 'es'] as const) {
  for (const edition of ['usa', 'europe', 'poland'] as const) {
    test.describe(`property panel — ${language.toUpperCase()} / ${edition}`, () => {
      test.use({ e2eConfig: { ownedProperties: [1, 3, 5, 32] } })

      test('keeps street, developed street, mortgaged street and railroad readable at all widths', async ({ page }, testInfo) => {
        const copy = locales[language]
        await page.setViewportSize({ width: 1280, height: 900 })
        await page.goto('/')
        await page.evaluate(() => window.localStorage.clear())
        await page.reload()
        await page.getByLabel('Language').selectOption(language)
        await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
        await page.getByLabel(copy.player1).fill('Alice')
        await page.getByLabel(copy.player2).fill('Bob')
        await page.getByRole('button', { name: copy.start }).click()

        const propertiesTab = page.getByRole('tab', { name: copy.propertiesTab, exact: true })
        if (await propertiesTab.isVisible()) await propertiesTab.click()

        const [streetName, developedName, railroadName, mortgagedName] = copy.names[edition]
        const cards = page.locator('.panel__property-card')
        const street = cards.filter({ hasText: streetName })
        const developed = cards.filter({ hasText: developedName })
        const railroad = cards.filter({ hasText: railroadName })
        const mortgaged = cards.filter({ hasText: mortgagedName })

        await expect(street).toHaveCount(1)
        await expect(street).toContainText(language === 'pl' ? '0 z 4 domów' : language === 'es' ? '0 de 4 casas' : '0 of 4 houses')
        await expect(developed).toHaveCount(1)
        await expect(railroad).toHaveCount(1)
        await expect(railroad).toHaveAttribute('data-property-type', 'railroad')
        await expect(mortgaged).toHaveCount(1)

        await developed.getByRole('button', { name: new RegExp(copy.buildHouse) }).click()
        await mortgaged.getByRole('button', { name: copy.mortgage, exact: true }).click()
        await expect(developed).toContainText(language === 'pl' ? '1 z 4 domów' : language === 'es' ? '1 de 4 casas' : '1 of 4 houses')
        await expect(mortgaged).toContainText(language === 'pl' ? 'Obciążona hipoteką' : language === 'es' ? 'Hipotecada' : 'Mortgaged')

        for (const viewport of viewports) {
          await page.setViewportSize({ width: viewport.width, height: viewport.height })
          if (await propertiesTab.isVisible()) await propertiesTab.click()
          await expect(street).toBeVisible()
          await expect(developed).toBeVisible()
          await expect(railroad).toBeVisible()
          await expect(mortgaged).toBeVisible()

          const geometry = await page.locator('.panel__properties').evaluate((panel) => {
            const panelRect = panel.getBoundingClientRect()
            const cards = [...panel.querySelectorAll<HTMLElement>('.panel__property-card')]
            const text = [...panel.querySelectorAll<HTMLElement>(
              '.panel__property-name, .panel__property-status, .panel__property-details dt, .panel__property-details dd',
            )]
            const buttons = [...panel.querySelectorAll<HTMLButtonElement>('.panel__property-actions button')]
            const longestWordWidths = text.map((element) => {
              const style = getComputedStyle(element)
              const canvas = document.createElement('canvas')
              const context = canvas.getContext('2d')
              if (context) context.font = style.font
              const words = (element.textContent ?? '').trim().split(' ')
              return { width: element.clientWidth, longestWord: Math.max(0, ...words.map((word) => context?.measureText(word).width ?? 0)) }
            })
            return {
              panelClientWidth: panel.clientWidth,
              panelScrollWidth: panel.scrollWidth,
              viewportWidth: document.documentElement.clientWidth,
              documentWidth: document.documentElement.scrollWidth,
              cards: cards.map((card) => {
                const rect = card.getBoundingClientRect()
                return { left: rect.left, right: rect.right, scrollWidth: card.scrollWidth, clientWidth: card.clientWidth }
              }),
              longestWordWidths,
              buttons: buttons.map((button) => {
                const rect = button.getBoundingClientRect()
                const card = button.closest('.panel__property-card')!.getBoundingClientRect()
                return {
                  visible: button.checkVisibility(),
                  height: rect.height,
                  left: rect.left,
                  right: rect.right,
                  cardLeft: card.left,
                  cardRight: card.right,
                  textFits: button.scrollWidth <= button.clientWidth,
                }
              }),
              panelLeft: panelRect.left,
              panelRight: panelRect.right,
            }
          })

          expect(geometry.documentWidth, `${viewport.name}px document overflow`).toBeLessThanOrEqual(geometry.viewportWidth)
          expect(geometry.panelScrollWidth, `${viewport.name}px panel overflow`).toBeLessThanOrEqual(geometry.panelClientWidth)
          for (const card of geometry.cards) {
            expect(card.left).toBeGreaterThanOrEqual(geometry.panelLeft - 1)
            expect(card.right).toBeLessThanOrEqual(geometry.panelRight + 1)
            expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1)
          }
          for (const word of geometry.longestWordWidths) {
            expect(word.longestWord, `${viewport.name}px longest word fits`).toBeLessThanOrEqual(word.width + 1)
          }
          for (const button of geometry.buttons) {
            expect(button.visible).toBe(true)
            expect(button.height).toBeGreaterThanOrEqual(44)
            expect(button.left).toBeGreaterThanOrEqual(button.cardLeft - 1)
            expect(button.right).toBeLessThanOrEqual(button.cardRight + 1)
            expect(button.textFits).toBe(true)
          }
          await page.screenshot({ path: testInfo.outputPath(`property-panel-${language}-${edition}-${viewport.name}.png`), fullPage: true })
        }
      })
    })
  }
}
