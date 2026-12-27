import { readFile } from 'node:fs/promises'
import { test, expect } from './fixtures'
import { finishedGamesTexts } from '../src/i18n/finishedGames'
import { gameFileTexts } from '../src/i18n/gameFile'

type AxeWindow = { axe: { run: (context: string) => Promise<{ violations: Array<{ id: string }> }> } }
type ShareWindow = { shared?: { name: string; text: string }; cancelShare?: boolean; sheetOpen?: boolean }

const SAVE = 'monopoly.game.save'

for (const viewport of [{ width: 280, height: 653 }, { width: 390, height: 740 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const locale of ['en', 'pl', 'es'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: viewport.width < 1000, e2eConfig: { playerCash: [900, 1500] } })

      test('a game goes on from a file', async ({ game, page }) => {
        void game
        const t = gameFileTexts[locale]
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => {
          localStorage.setItem('monopoly-language', value)
          Object.assign(navigator, { canShare: undefined })
        }, locale)
        await page.goto('/')
        await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
        await page.locator('.setup__player-name').nth(1).fill('Maksymilian')
        await page.locator('.setup__start').tap()

        // Saved from the settings.
        await page.locator('.header__settings-button').click()
        const save = page.getByRole('button', { name: t.save, exact: true })
        await save.scrollIntoViewIfNeeded()
        await page.screenshot({ path: `test-results/game-file-menu-${viewport.width}-${locale}.png` })
        const [download] = await Promise.all([page.waitForEvent('download'), save.click()])
        expect(download.suggestedFilename()).toMatch(/^monopoly-\d{4}-\d\d-\d\d\.txt$/)
        const text = await readFile(await download.path(), 'utf8')
        const kept = await page.evaluate((key) => localStorage.getItem(key), SAVE)
        expect(JSON.parse(text)).toEqual(JSON.parse(kept!))

        // Another device: nothing saved there.
        await page.goto('about:blank')
        await page.goto('/')
        await page.evaluate((key) => localStorage.removeItem(key), SAVE)
        await page.reload()
        const games = page.locator('.finished-games__open')
        await expect(games).toHaveText(finishedGamesTexts[locale].title)
        await games.click()
        const open = page.getByRole('button', { name: t.open })
        await expect(open).toBeInViewport({ ratio: 1 })
        const pick = async (name: string, content: string) => {
          const [chooser] = await Promise.all([page.waitForEvent('filechooser'), open.click()])
          await chooser.setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) })
        }
        await pick('notes.txt', 'milk, bread')
        await expect(page.locator('.open-game-file [role="alert"]')).toHaveText(t.invalid)
        await pick('newer.txt', JSON.stringify({ ...JSON.parse(text), version: 99 }))
        await expect(page.locator('.open-game-file [role="alert"]')).toHaveText(t.incompatible)
        await page.screenshot({ path: `test-results/game-file-refused-${viewport.width}-${locale}.png` })
        expect(await page.locator('.open-game-file').evaluate((element) => element.scrollWidth <= element.clientWidth && element.getBoundingClientRect().right <= innerWidth)).toBe(true)

        await pick('monopoly.txt', text)
        const found = page.getByRole('region', { name: t.title })
        await expect(found).toContainText('Maksymilian')
        await expect(found, 'nothing to lose on this device').not.toContainText(t.replaces)
        await expect(page.locator('.open-game-file [role="alert"]')).toHaveCount(0)
        await expect(found.getByRole('heading')).toBeFocused()
        await found.getByRole('button', { name: t.cancel }).click()
        await expect(open).toBeFocused()
        await pick('monopoly.txt', text)
        const start = found.getByRole('button', { name: t.start })
        await expect(start).toBeInViewport({ ratio: 1 })
        expect(await found.evaluate((element) => element.scrollWidth <= element.clientWidth && element.getBoundingClientRect().right <= innerWidth)).toBe(true)
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
        expect((await page.evaluate(() => (window as unknown as AxeWindow).axe.run('.finished-games'))).violations.map(({ id }) => id)).toEqual([])
        await page.screenshot({ path: `test-results/game-file-${viewport.width}-${locale}.png` })
        await start.click()
        await expect(page.locator('.setup')).toHaveCount(0)
        await expect(page.locator('dialog[open]')).toHaveCount(0)
        expect(JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SAVE))!).game).toEqual(JSON.parse(text).game)

        // With a game on the device, that one waits among the unfinished games.
        await page.reload()
        await page.locator('.setup--saved button').last().click()
        await games.click()
        await pick('monopoly.txt', text)
        await expect(found).not.toContainText(t.replaces)
      })
    })
  }
}

test.describe('share sheet', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })

  test('a phone shares the file, and closing the sheet downloads nothing', async ({ game, page }) => {
    void game
    await page.addInitScript(() => {
      Object.assign(navigator, {
        canShare: () => true,
        share: async ({ files }: { files: File[] }) => {
          const state = window as unknown as ShareWindow
          if (state.sheetOpen) throw new DOMException('already sharing', 'InvalidStateError')
          if (state.cancelShare) throw new DOMException('closed', 'AbortError')
          state.shared = { name: files[0].name, text: await files[0].text() }
        },
      })
    })
    let downloads = 0
    page.on('download', () => { downloads++ })
    await page.goto('/')
    await page.locator('.setup__start').tap()
    await page.locator('.header__settings-button').click()
    const save = page.getByRole('button', { name: gameFileTexts.en.save, exact: true })
    await save.click()
    await expect.poll(() => page.evaluate(() => (window as unknown as ShareWindow).shared?.name)).toMatch(/^monopoly-.*\.txt$/)
    await page.evaluate(() => { (window as unknown as ShareWindow).cancelShare = true })
    await save.click()
    await page.evaluate(() => { (window as unknown as ShareWindow).sheetOpen = true })
    await save.click()
    await page.waitForTimeout(300)
    expect(downloads).toBe(0)
  })
})
