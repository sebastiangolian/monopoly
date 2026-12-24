import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

// Stage 51: computer controls appear only when a computer plays, aligned with a visible label.
// Stage 52: the current-player dot in the panel always comes with a readable name.

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
] as const

async function startGame(page: Page, locale: string, edition: string, withComputer: boolean) {
  await page.goto('/')
  await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
  await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
  const names = page.locator('form.setup input[type="text"]')
  await names.nth(0).fill('Anna')
  await names.nth(1).fill('Bartek')
  if (withComputer) await page.locator('input[name="player-controller-1"][value="computer"]').check()
  await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())
  await expect(page.locator('.board')).toBeVisible()
}

/** WCAG contrast of an element's text against the first opaque background behind it. */
function textContrast(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((element) => {
    const parse = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number)
    const luminance = ([r, g, b]: number[]) => {
      const channel = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    let background = 'rgb(255, 255, 255)'
    for (let node: Element | null = element; node; node = node.parentElement) {
      const value = getComputedStyle(node).backgroundColor
      const [, , , alpha = 1] = parse(value)
      if (value !== 'transparent' && alpha >= 0.9) { background = value; break }
    }
    const color = getComputedStyle(element).color
    const [l1, l2] = [luminance(parse(color)), luminance(parse(background))].sort((a, b) => b - a)
    return { text: element.textContent?.trim() ?? '', color, background, ratio: Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100 }
  })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  test(`${viewport.name}: computer controls only with a computer player and the turn line names the player`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    for (const locale of locales) {
      for (const edition of editions) {
        const label = `${viewport.name} ${locale}/${edition}`

        await startGame(page, locale, edition, false)
        await expect(page.locator('#computer-turn-speed'), `${label}: humans-only game shows the speed select`).toHaveCount(0)
        await expect(page.locator('.panel__computer-pause'), `${label}: humans-only game shows Pause computer`).toHaveCount(0)

        // On phones the board centre names the player.
        const turnSelector = viewport.name === 'phone' ? '.phone-status__turn' : '.panel__turn'
        const turn = page.locator(turnSelector)
        await expect(turn, `${label}: turn line`).toBeVisible()
        await expect(turn.locator('strong'), `${label}: turn line names the player`).toContainText('Anna')
        const name = await textContrast(page, `${turnSelector} strong`)
        expect(name.ratio, `${label}: turn name "${name.text}" is ${name.color} on ${name.background}`).toBeGreaterThanOrEqual(4.5)

        await startGame(page, locale, edition, true)
        // On phones the speed is in the Settings menu and the pause button in the action bar.
        if (viewport.name === 'phone') {
          await page.locator('.header__settings-button').click()
          await expect(page.locator('.header__computer-speed select'), `${label}: speed select`).toBeVisible()
          continue
        }
        const speedLabel = page.locator('.panel__computer-speed label')
        const speed = page.locator('#computer-turn-speed')
        await expect(speedLabel, `${label}: speed label`).toBeVisible()
        await expect(speed, `${label}: speed select`).toBeVisible()
        await expect(page.locator('.panel__computer-pause'), `${label}: pause button`).toBeVisible()
        const labelContrast = await textContrast(page, '.panel__computer-speed label')
        expect(labelContrast.ratio, `${label}: speed label "${labelContrast.text}" is ${labelContrast.color} on ${labelContrast.background}`).toBeGreaterThanOrEqual(4.5)
        const [labelBox, speedBox] = [await speedLabel.boundingBox(), await speed.boundingBox()]
        const labelCentre = labelBox!.y + labelBox!.height / 2
        const speedCentre = speedBox!.y + speedBox!.height / 2
        expect(Math.abs(labelCentre - speedCentre), `${label}: label centre y=${labelCentre}, select centre y=${speedCentre}`).toBeLessThanOrEqual(4)
      }
    }
  })
}
