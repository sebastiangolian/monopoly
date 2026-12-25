import { test, expect } from './fixtures'

// The next action stands in a narrow column beside the board: its words are never cut in the middle.
for (const [width, height, textSize] of [[568, 320, 16], [640, 360, 24], [740, 360, 20], [844, 390, 24], [280, 653, 24], [360, 640, 16]] as const) {
  test.describe(`${width}x${height} ${textSize}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })
    test('the words of the next action are whole in a wide font', async ({ page, browserName }) => {
      test.skip(textSize !== 16 && browserName !== 'chromium', 'Only Chromium lets a test set the text size.')
      if (textSize !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: textSize } })
      await page.goto('/')
      await page.locator('.setup__start').click()
      const broken = await page.locator('.mobile-action-bar__actions > button').first().evaluate((button: HTMLElement) => {
        // Every letter as wide as in Verdana, whatever fonts the computer has.
        button.style.letterSpacing = '0.06em'
        return ['Zakończ turę', 'Rzuć kośćmi', 'Terminar turno', 'Tirar los dados', 'End turn'].filter((text) => {
          button.textContent = text
          const range = document.createRange()
          return Array.from(text.matchAll(/\S+/g)).some((word) => {
            range.setStart(button.firstChild!, word.index)
            range.setEnd(button.firstChild!, word.index + word[0].length)
            return range.getClientRects().length > 1 || button.scrollWidth > button.clientWidth + 1
          })
        })
      })
      expect(broken).toEqual([])
    })
  })
}
