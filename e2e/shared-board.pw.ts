import { test, expect } from './fixtures'
import { sharedBoardTexts } from '../src/i18n/sharedBoard'

for (const [width, height, textSize, locale, scheme] of [[390, 740, 16, 'pl', 'light'], [280, 653, 16, 'es', 'dark'], [390, 740, 24, 'es', 'light'], [844, 390, 16, 'pl', 'dark'], [1280, 800, 16, 'en', 'light']] as const) {
  test.describe(`${width}x${height} ${textSize} ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: width < 1100, colorScheme: scheme })
    test('a board with own names reaches another device by a link', async ({ page, browser, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      const t = sharedBoardTexts[locale]
      const prepare = async (target: typeof page) => {
        if (textSize !== 16) await (await target.context().newCDPSession(target)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
        await target.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
        await target.addInitScript((value) => {
          localStorage.setItem('monopoly-language', value)
          Object.assign(window, { sent: [] })
          Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => { (window as unknown as { sent: ShareData[] }).sent.push(data) } })
          Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { sent: ShareData[] }).sent.push({ url: text.split('\n').at(-1) }) } } })
        }, locale)
      }
      await prepare(page)
      await page.goto('/')
      await page.locator('.setup__edition--own input').click()
      await page.locator('.own-board__name input').fill('Święta u Babci')
      const fields = page.locator('.own-board__group input[type="text"]')
      for (const [place, name] of ['Kuchnia', 'Spiżarnia', 'Żółty pokój'].entries()) await fields.nth(place).fill(name)
      await page.locator('.own-board__footer button').click()
      await page.getByRole('button', { name: t.share }).click()
      await page.screenshot({ path: `test-results/share-${width}-${textSize}-send.png` })
      const { url } = await page.evaluate(() => (window as unknown as { sent: ShareData[] }).sent[0])
      expect(url).toMatch(/\/monopoly\/#board=[\w-]+$/)

      // The other device has a board of its own and a saved game.
      const other = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, colorScheme: scheme })).newPage()
      await prepare(other)
      await other.goto(url!.split('#')[0])
      await other.locator('.setup__edition--own input').click()
      await other.locator('.own-board__name input').fill('Biuro')
      await other.locator('.own-board__group input[type="text"]').first().fill('Recepcja')
      await other.locator('.own-board__footer button').click()
      await other.locator('.setup__start').click()
      await expect(other.locator('.board > .space').nth(1)).toContainText('Recepcja')
      await other.goto('about:blank')
      await other.goto(url!)
      const question = other.locator('dialog.shared-board')
      await expect(question).toContainText('Święta u Babci')
      await expect(question).toContainText('Kuchnia, Spiżarnia, Żółty pokój')
      await expect(question, 'the board that would be lost').toContainText('Biuro')
      await other.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      expect(await other.evaluate(async () => (await (window as unknown as { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }).axe.run('dialog.shared-board')).violations.map(({ id }) => id))).toEqual([])
      expect(await question.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBe(true)
      await other.screenshot({ path: `test-results/share-${width}-${textSize}-question.png` })
      expect(other.url()).not.toContain('#')

      await question.getByRole('button', { name: t.take }).click()
      await expect(question).toHaveCount(0)
      await expect(other.locator('.setup__own-board')).toContainText('Święta u Babci')
      // The saved game is still there.
      await expect(other.locator('.setup__saved-note')).toBeVisible()
      await other.locator('.setup__start').click()
      await expect(other.locator('.board > .space').nth(1)).toContainText('Kuchnia')
      await other.context().close()
    })
  })
}

test('a damaged link, a board refused and a board that comes during a game', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#board=abc')
  const dialog = page.locator('dialog.shared-board')
  await expect(dialog).toContainText(sharedBoardTexts.en.damaged)
  await dialog.getByRole('button').click()
  await expect(dialog).toHaveCount(0)
  await page.locator('.setup__start').click()
  const hash = await page.evaluate(() => {
    const names = Array.from({ length: 28 }, (_, place) => place === 0 ? 'Harbour' : '')
    return `#board=${btoa(`usa:${JSON.stringify(['Seaside', ...names])}`).replace(/=+$/, '')}`
  })
  await page.evaluate((value) => { location.hash = value }, hash)
  await expect(dialog).toContainText('Seaside')
  await dialog.getByRole('button', { name: sharedBoardTexts.en.leave }).click()
  await expect(dialog).toHaveCount(0)
  await page.evaluate((value) => { location.hash = value }, hash)
  await dialog.getByRole('button', { name: sharedBoardTexts.en.take }).click()
  // The game goes on as it was; the board waits for the next one.
  await expect(page.locator('.board > .space').nth(1)).toContainText('Mediter')
  await page.locator('.header__settings-button').click()
  await page.locator('.header__restart').click()
  await page.getByRole('alertdialog').getByRole('button').first().click()
  await expect(page.locator('.setup__own-board')).toContainText('Seaside')
})

const linkWith = (name: string, street: string) => `#board=${btoa(`usa:${JSON.stringify([name, street, ...Array.from({ length: 27 }, () => '')])}`).replace(/=+$/, '')}`

test('a taken board leaves the number of players as it was', async ({ page }) => {
  await page.goto('/')
  await page.locator('.setup__player-name').first().fill('Ann')
  await page.evaluate((hash) => { location.hash = hash }, linkWith('Seaside', 'Harbour'))
  await page.getByRole('button', { name: sharedBoardTexts.en.take }).click()
  await expect(page.locator('.setup__player-name')).toHaveCount(2)
  await page.goto('icon.svg')
  await page.goto('/')
  await expect(page.locator('.setup__player-name')).toHaveCount(2)
  await expect(page.locator('.setup__player-name').first()).toHaveValue('Ann')
  await expect(page.locator('.setup__own-board')).toContainText('Seaside')
})

test('a board that is not finished is not lost without a word', async ({ page }) => {
  await page.goto('/')
  await page.locator('.setup__edition--own input').click()
  await page.locator('.own-board__name input').fill('Office')
  // Two equal names: this board cannot be played yet.
  const fields = page.locator('.own-board__group input[type="text"]')
  for (const place of [0, 1]) await fields.nth(place).fill('Kitchen')
  await page.keyboard.press('Escape')
  await page.evaluate((hash) => { location.hash = hash }, linkWith('Seaside', 'Harbour'))
  const question = page.locator('dialog.shared-board')
  await expect(question).toContainText('It takes the place of your own board Office.')
  await question.getByRole('button', { name: sharedBoardTexts.en.leave }).click()
  await page.locator('.setup__edition--own input').click()
  await expect(fields.nth(1)).toHaveValue('Kitchen')
})

test('a taken board stays chosen when the storage is full', async ({ page }) => {
  await page.goto('/')
  await page.locator('.setup__edition--own input').click()
  await page.locator('.own-board__name input').fill('Office')
  await page.locator('.own-board__group input[type="text"]').first().fill('Kitchen')
  await page.locator('.own-board__footer button').click()
  await page.evaluate((hash) => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
    location.hash = hash
  }, linkWith('Seaside', 'Harbour'))
  await page.getByRole('button', { name: sharedBoardTexts.en.take }).click()
  await page.locator('.setup__own-board button').first().click()
  await expect(page.locator('.own-board__name input')).toHaveValue('Seaside')
  await page.keyboard.press('Escape')
  await expect(page.locator('.setup__own-board')).toContainText('Seaside')
})
