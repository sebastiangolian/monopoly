import { expect, test } from './fixtures'

const phoneViewports = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
]

for (const viewport of phoneViewports) {
  test.describe(`Stage 30 board interactions at ${viewport.width}px`, () => {
    test.use({ viewport })

    test('keeps names readable and page scrolling independent of board gestures', async ({ game, page }) => {
      await game.startGame()
      const board = page.locator('.board')
      const stage = page.locator('.board-viewport__stage')
      await expect(board).toBeVisible()
      // Stage 47 keeps compact edition names and prices visible at the default phone zoom.
      const firstPropertyName = page.locator('.space--property .space__name').first()
      await expect(firstPropertyName).toBeVisible()
      const defaultNameSize = await firstPropertyName.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
      expect(defaultNameSize).toBeGreaterThanOrEqual(10)
      await expect(page.locator('.space__note').first()).toBeVisible()
      for (let step = 0; step < 4; step++) await page.getByRole('button', { name: 'Zoom in' }).click()
      await expect(page.locator('.board-viewport__zoom')).toHaveText('200%')
      await expect(firstPropertyName).toBeVisible()
      const nameSize = await firstPropertyName.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
      expect(nameSize).toBeGreaterThanOrEqual(10)
      await page.getByRole('button', { name: 'Fit board' }).click()

      const metrics = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }))
      expect(metrics.document).toBeLessThanOrEqual(metrics.viewport)
      expect(metrics.body).toBeLessThanOrEqual(metrics.viewport)

      await stage.focus()
      await page.keyboard.press('+')
      await expect(page.locator('.board-viewport__zoom')).toHaveText('125%')
      await page.keyboard.press('0')
      await expect(page.locator('.board-viewport__zoom')).toHaveText('100%')

      // Scrolling outside the board remains a page gesture, not a board pan.
      const transformBeforeScroll = await board.getAttribute('style')
      await page.mouse.move(4, 4)
      await page.mouse.wheel(0, 120)
      await expect(board).toHaveAttribute('style', transformBeforeScroll ?? '')
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(0)
    })

    test('supports touch double-tap zoom and drag pan without horizontal page overflow', async ({ game, page }) => {
      await game.startGame()
      const stage = page.locator('.board-viewport__stage')
      await stage.evaluate((element) => { (element as HTMLElement & { setPointerCapture: (id: number) => void }).setPointerCapture = () => {} })
      const box = await stage.boundingBox()
      if (!box) throw new Error('Board viewport has no layout box')
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2

      await page.dispatchEvent('.board-viewport__stage', 'pointerdown', { pointerId: 11, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })
      await page.dispatchEvent('.board-viewport__stage', 'pointerup', { pointerId: 11, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })
      await page.waitForTimeout(80)
      await page.dispatchEvent('.board-viewport__stage', 'pointerdown', { pointerId: 12, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })
      await expect(page.locator('.board-viewport__zoom')).toHaveText('200%')

      await page.dispatchEvent('.board-viewport__stage', 'pointerdown', { pointerId: 13, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })
      const before = await page.locator('.board').getAttribute('style')
      await page.dispatchEvent('.board-viewport__stage', 'pointermove', { pointerId: 13, pointerType: 'touch', clientX: x + 36, clientY: y + 24, isPrimary: true })
      await page.dispatchEvent('.board-viewport__stage', 'pointerup', { pointerId: 13, pointerType: 'touch', clientX: x + 36, clientY: y + 24, isPrimary: true })
      const after = await page.locator('.board').getAttribute('style')
      expect(after).not.toBe(before)

      const widths = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth }))
      expect(widths.document).toBeLessThanOrEqual(widths.viewport)
      await page.getByRole('button', { name: 'Fit board' }).click()
      await expect(page.locator('.board-viewport__zoom')).toHaveText('100%')
      // Do not let the previous drag be mistaken for the first tap of a double-tap.
      await page.waitForTimeout(350)
      await page.dispatchEvent('.board-viewport__stage', 'pointerdown', { pointerId: 21, pointerType: 'touch', clientX: x - 40, clientY: y, isPrimary: true })
      await page.dispatchEvent('.board-viewport__stage', 'pointerdown', { pointerId: 22, pointerType: 'touch', clientX: x + 40, clientY: y, isPrimary: false })
      await page.dispatchEvent('.board-viewport__stage', 'pointermove', { pointerId: 22, pointerType: 'touch', clientX: x + 80, clientY: y, isPrimary: false })
      await expect(page.locator('.board-viewport__zoom')).toHaveText('150%')
      await page.dispatchEvent('.board-viewport__stage', 'pointerup', { pointerId: 21, pointerType: 'touch', clientX: x - 40, clientY: y, isPrimary: true })
      await page.dispatchEvent('.board-viewport__stage', 'pointerup', { pointerId: 22, pointerType: 'touch', clientX: x + 60, clientY: y, isPrimary: false })
    })

    test('opens the property bottom sheet and preserves focus and close interactions', async ({ game, page }) => {
      await game.startGame()
      const trigger = page.locator('.space--property .space__details-trigger').first()
      await trigger.scrollIntoViewIfNeeded()
      await trigger.focus()
      await page.keyboard.press('Enter')

      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await expect(dialog).toHaveAttribute('aria-modal', 'true')
      await expect(dialog.locator('.space-dialog__facts')).toBeVisible()
      await expect(dialog.locator('.space-dialog__rent-table')).toBeVisible()
      const close = dialog.getByRole('button', { name: 'Close property details' })
      await expect(close).toBeVisible()
      await close.focus()
      await page.keyboard.press('Tab')
      await expect(close).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(trigger).toBeFocused()

      await trigger.click()
      await expect(dialog).toBeVisible()
      await dialog.evaluate((element) => {
        const touch = (y: number) => new Touch({ identifier: 1, target: element, clientX: 20, clientY: y })
        element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(100)], changedTouches: [touch(100)] }))
        element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(210)] }))
      })
      await expect(dialog).toBeHidden()

      await trigger.click()
      await expect(dialog).toBeVisible()
      await page.locator('.space-dialog__backdrop').click({ position: { x: 4, y: 4 } })
      await expect(dialog).toBeHidden()
    })
  })
}

test('tablet and desktop board geometry stays within the established centered panel', async ({ game, page }) => {
  await game.startGame()
  for (const viewport of [{ width: 768, height: 1024 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport)
    await expect(page.locator('.mobile-action-bar')).toBeHidden()
    const geometry = await page.locator('.game-layout__panel').evaluate((panel) => {
      const board = document.querySelector('.board')!.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      return {
        panelPosition: getComputedStyle(panel).position,
        board: { left: board.left, right: board.right, top: board.top, bottom: board.bottom },
        panel: { left: panelRect.left, right: panelRect.right, top: panelRect.top, bottom: panelRect.bottom },
      }
    })
    expect(geometry.panelPosition).toBe('relative')
    if (viewport.width >= 1100) {
      expect(geometry.panel.left).toBeGreaterThanOrEqual(geometry.board.right - 1)
    } else {
      expect(geometry.panel.top).toBeGreaterThanOrEqual(geometry.board.bottom - 1)
    }
  }
})

test('prices remain available on tablet and phone boards', async ({ game, page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await game.startGame()
  const price = page.locator('.space__note').first()
  await expect(price).toBeVisible()
  // Stage 47 keeps both the compact name and price available at default phone zoom.
  await expect(page.locator('.space--property .space__name').first()).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(price).toBeVisible()
})
