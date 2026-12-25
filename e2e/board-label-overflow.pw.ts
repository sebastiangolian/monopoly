import { expect, test, type Page } from '@playwright/test'

const languages = {
  en: { label: 'Language', start: 'Start game', player1: 'Player 1 name', player2: 'Player 2 name' },
  pl: { label: 'Język', start: 'Rozpocznij grę', player1: 'Imię gracza 1', player2: 'Imię gracza 2' },
  es: { label: 'Idioma', start: 'Iniciar partida', player1: 'Nombre del jugador 1', player2: 'Nombre del jugador 2' },
} as const

const editions = ['usa', 'europe', 'poland'] as const
// Phones have their own labels: see phone-board-names.
const viewports = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 1366 },
] as const

async function startBoard(page: Page, language: keyof typeof languages, edition: typeof editions[number]) {
  const copy = languages[language]
  await page.goto('/')
  await page.evaluate(() => window.localStorage.clear())
  await page.reload()
  // Storage was just cleared, so the UI starts in the default language: match any label.
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(language)
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  await page.getByRole('textbox', { name: copy.player1 }).fill('Alice')
  await page.getByRole('textbox', { name: copy.player2 }).fill('Bob')
  await page.getByRole('button', { name: copy.start }).click()
  await expect(page.locator('.board .space__name')).toHaveCount(40)
}

test('board labels fit every edition, language and required viewport', async ({ page }) => {
  test.setTimeout(180_000)

  for (const language of ['en', 'pl', 'es'] as const) {
    for (const edition of editions) {
      await startBoard(page, language, edition)

      for (const viewport of viewports) {
        await page.setViewportSize(viewport)
        await expect(page.locator('.board .space__name').first()).toBeVisible()

        const measurements = await measureLabels(page)
        expectLabelsFit(measurements, language, `${language}/${edition} at ${viewport.width}x${viewport.height}`)
      }
    }
  }
})

type LabelMeasurement = Awaited<ReturnType<typeof measureLabels>>[number]

function expectLabelsFit(measurements: LabelMeasurement[], language: string, context: string) {
  const overflowing = measurements.filter((item) =>
    item.scrollWidth > item.clientWidth + 1 ||
    // Fonts with tall letters reach a little out of the tight lines; a line too many is a whole letter high.
    item.scrollHeight > item.clientHeight + 0.25 * item.fontSize ||
    item.sectionOverlap ||
    item.outsideSpace ||
    item.lang !== language ||
    item.hyphens !== 'auto' ||
    item.wordBreak !== 'normal' ||
    item.overflowWrap !== 'normal',
  )
  expect(overflowing, `${context}: ${JSON.stringify(overflowing)}`).toEqual([])
}

/** Visible board labels only; label and space rectangles both include the zoom transform. */
function measureLabels(page: Page) {
  return page.locator('.board .space__name').evaluateAll((labels) => labels
    .filter((label) => getComputedStyle(label).display !== 'none')
    .map((label) => {
          const element = label as HTMLElement
          const content = element.closest('.space__content') as HTMLElement
          const space = element.closest('.space') as HTMLElement
          const style = getComputedStyle(element)
          const labelRect = element.getBoundingClientRect()
          const spaceRect = space.getBoundingClientRect()
          const sectionRects = Array.from(content.children)
            .filter((section) => getComputedStyle(section).display !== 'none')
            .map((section) => (section as HTMLElement).getBoundingClientRect())
          const sectionOverlap = sectionRects.some((rect, index) => sectionRects.slice(index + 1).some((other) =>
            Math.min(rect.right, other.right) - Math.max(rect.left, other.left) > 1 &&
            Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top) > 1,
          ))
          return {
            name: element.textContent?.trim().replace(/\s+/g, ' '),
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
            scrollHeight: element.scrollHeight,
            clientHeight: element.clientHeight,
            fontSize: Number.parseFloat(style.fontSize),
            lang: element.lang,
            hyphens: style.hyphens,
            wordBreak: style.wordBreak,
            overflowWrap: style.overflowWrap,
            sectionOverlap,
            outsideSpace: labelRect.left < spaceRect.left - 1 ||
              labelRect.right > spaceRect.right + 1 ||
              labelRect.top < spaceRect.top - 1 ||
              labelRect.bottom > spaceRect.bottom + 1,
          }
    }))
}
