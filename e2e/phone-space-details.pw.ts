import { test, expect } from './fixtures'

// On phones any part of a space opens its details, and the neighbours are one tap or swipe away.

type AxeWindow = {
  axe: { run: (context: string) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> }
}

const locales = ['en', 'pl', 'es'] as const
const editions = ['usa', 'europe', 'poland'] as const
const viewports = [{ width: 390, height: 664 }, { width: 360, height: 640 }] as const

test.beforeEach(async ({ page }) => {
  // Measure the sheet at rest, not halfway through its entrance.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { localStorage.removeItem('monopoly.game.save'); localStorage.removeItem('monopoly-last-setup') })
})

for (const viewport of viewports) {
  for (const locale of locales) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { propertyOwners: { 6: 1 }, buildings: {} } })

      test('a tap on the edge of a space opens it and the neighbours follow', async ({ game, page }) => {
        void game // installs the deterministic state before the app loads
        for (const edition of editions) {
          const label = `${viewport.width} ${locale}/${edition}`
          await page.goto('/')
          await page.getByLabel(/^(Language|Język|Idioma)$/).selectOption(locale)
          await page.locator(`input[name="board-edition"][value="${edition}"]`).check()
          await page.locator('form.setup').evaluate((form: HTMLFormElement) => form.requestSubmit())

          // The colour band at the top of the seventh space, away from its price.
          const space = page.locator('.board > .space').nth(6)
          const name = await space.locator('.space__name-full').textContent()
          const box = (await space.boundingBox())!
          await page.touchscreen.tap(box.x + box.width / 2, box.y + 5)
          const dialog = page.locator('.space-dialog')
          await expect(dialog.getByRole('heading', { level: 2 }), label).toHaveText(name!)

          const layout = await dialog.evaluate((sheet) => ({
            scrolls: sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1,
            boardInView: sheet.getBoundingClientRect().top >= 100,
            onTop: sheet.contains(document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 30)),
          }))
          expect(layout, `${label}: ${JSON.stringify(layout)}`).toEqual({ scrolls: false, boardInView: true, onTop: true })

          await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.space-dialog'))
          expect(audit.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target.join(' ')) })), label).toEqual([])

          const names = page.locator('.board > .space .space__name-full')
          await dialog.locator('.space-dialog__neighbours button').nth(1).tap()
          await expect(dialog.getByRole('heading', { level: 2 }), `${label}: next`).toHaveText((await names.nth(8).textContent())!)
          await dialog.evaluate((element) => {
            const touch = (x: number) => new Touch({ identifier: 1, target: element, clientX: x, clientY: 400 })
            element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(100)], changedTouches: [touch(100)] }))
            element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(220)] }))
          })
          await expect(dialog.getByRole('heading', { level: 2 }), `${label}: swipe back`).toHaveText(name!)
          await dialog.locator('.space-dialog__close').tap()
          await expect(dialog, label).toHaveCount(0)
          await expect(space.locator('.space__details-trigger'), `${label}: focus returns to the tapped space`).toBeFocused()
        }
      })
    })
  }
}

test.describe('the rent earned so far', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [2, 4], propertyOwners: { 6: 1 } } })
  test('grows with a visit and is not there without an owner', async ({ game, page }) => {
    void game
    await page.addInitScript(() => localStorage.setItem('monopoly-language', 'es'))
    await page.goto('/')
    await page.locator('.setup__start').click()
    const open = (index: number) => page.locator('.board > .space').nth(index).locator('.space__details-trigger').click()
    const earned = page.locator('.space-dialog [data-fact="earned"] dd')
    await open(6)
    await expect(earned).toHaveText('$0')
    await page.keyboard.press('Escape')
    await page.locator('.mobile-action-bar__actions > button').first().click()
    await expect(page.locator('.player-hud__cash').first()).toHaveText('$1,494')
    await open(6)
    await expect(earned).toHaveText('$6')
    await page.screenshot({ path: 'test-results/earned.png' })
    await page.keyboard.press('Escape')
    await open(8)
    await expect(page.locator('.space-dialog__facts')).toBeVisible()
    await expect(earned).toHaveCount(0)
  })
})

test.describe('enlarged text', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })
  test('the names of the neighbours stay whole', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
    await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24 } })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.locator('.setup__start').click()
    await page.locator('.board > .space').nth(1).locator('.space__details-trigger').click()
    const dialog = page.locator('dialog[open], [role="dialog"]').filter({ has: page.locator('.space-dialog__neighbours') })
    const next = dialog.locator('.space-dialog__neighbours button').nth(1)
    const cut: string[] = []
    for (let step = 0; step < 28; step++) {
      cut.push(...await dialog.locator('.space-dialog__neighbour-name').evaluateAll((names) => names.filter((name) => name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1).map((name) => name.textContent!)))
      await next.click()
    }
    await page.screenshot({ path: 'test-results/neighbours.png' })
    expect([...new Set(cut)]).toEqual([])
  })
})
