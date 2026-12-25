import { test, expect } from './fixtures'

// In the narrow column of a phone on its side the name of the computer was squeezed into one letter per line.

for (const viewport of [{ width: 280, height: 653 }, { width: 360, height: 640 }, { width: 390, height: 740 }, { width: 568, height: 320 }, { width: 640, height: 360 }, { width: 740, height: 390 }, { width: 844, height: 390 }]) {
  for (const locale of ['en', 'pl', 'es']) {
    test.describe(`${viewport.width}x${viewport.height} ${locale}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true, e2eConfig: { dice: [1, 3] } })

      test('says which computer is thinking on every tab', async ({ game, page }) => {
        void game
        await page.addInitScript((value) => localStorage.setItem('monopoly-language', value), locale)
        await page.goto('/')
        await page.locator('input[name="player-controller-1"][value="computer"]').check()
        await page.locator('.setup__player-name').nth(1).fill('Bartholomew')
        await page.locator('.setup__start').tap()
        for (let step = 0; step < 2; step++) await page.locator('.mobile-action-bar__actions > button').first().tap()
        const bar = page.locator('.mobile-action-bar--computer')
        await expect(bar).toBeVisible()
        for (const tab of ['players', 'game']) {
          const layout = await page.evaluate(async (name) => {
            document.getElementById(`mobile-tab-${name}`)!.click()
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            if (document.querySelector<HTMLElement>('.panel')!.dataset.mobileTabActive !== name) return 'the tab did not open'
            const status = document.querySelector<HTMLElement>('.mobile-action-bar--computer .mobile-action-bar__status strong')
            if (!status) return null
            const box = document.querySelector('.mobile-action-bar')!.getBoundingClientRect()
            const text = status.getBoundingClientRect()
            return {
              // The narrowest screens on their side show only the piece; the name stays for screen readers.
              squeezed: text.width < (innerWidth > innerHeight && innerWidth <= 784 ? 1 : 60) || !document.querySelector('.mobile-action-bar__status .token')!.getBoundingClientRect().width,
              outside: text.top < box.top - 1 || text.bottom > box.bottom + 1,
              tabsCovered: document.querySelector('.mobile-panel-tabs')!.getBoundingClientRect().top < box.bottom - 1,
              buttonsOutside: Array.from(document.querySelectorAll('.mobile-action-bar__actions > button')).some((button) => { const own = button.getBoundingClientRect(); return own.top < box.top - 1 || own.bottom > box.bottom + 1 }),
              cut: Array.from(document.querySelectorAll<HTMLElement>('.mobile-action-bar__actions > button')).some((button) => button.scrollWidth > button.clientWidth + 1 || button.getBoundingClientRect().right > innerWidth),
            }
          }, tab)
          expect(layout, `the bar on the ${tab} tab`).toEqual({ squeezed: false, outside: false, tabsCovered: false, buttonsOutside: false, cut: false })
        }
      })
    })
  }
}
