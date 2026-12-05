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
      // Stage 47 requires every board label to remain visible and at least 10px
      // on screen at the default phone zoom, with prices retained as separate rows.
      const labels = page.locator('.board .space__name')
      await expect(labels).toHaveCount(40)
      await expect(labels.first()).toBeVisible()
      const defaultLabelSizes = await labels.evaluateAll((elements) => elements.map((element) => ({
        visible: (element as HTMLElement).getBoundingClientRect().width > 0 &&
          (element as HTMLElement).getBoundingClientRect().height > 0 &&
          getComputedStyle(element).visibility === 'visible' &&
          getComputedStyle(element).display !== 'none',
        fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
      })))
      expect(defaultLabelSizes.every((label) => label.visible && label.fontSize >= 10), `Default-zoom label measurements at ${viewport.width}x${viewport.height}: ${JSON.stringify(defaultLabelSizes)}`).toBe(true)
      const prices = page.locator('.board .space__note')
      await expect(prices).not.toHaveCount(0)
      for (const price of await prices.all()) await expect(price).toBeVisible()

      for (let step = 0; step < 4; step++) await page.getByRole('button', { name: 'Zoom in' }).click()
      await expect(page.locator('.board-viewport__zoom')).toHaveText('200%')
      const zoomedLabelSizes = await labels.evaluateAll((elements) => {
        const zoom = Number.parseFloat(getComputedStyle(document.querySelector('.board')!).getPropertyValue('--board-zoom')) || 2
        return elements.map((element) => ({
          visible: (element as HTMLElement).getBoundingClientRect().width > 0 &&
            (element as HTMLElement).getBoundingClientRect().height > 0 &&
            getComputedStyle(element).visibility === 'visible' &&
            getComputedStyle(element).display !== 'none',
          effectiveFontSize: Number.parseFloat(getComputedStyle(element).fontSize) * zoom,
        }))
      })
      expect(zoomedLabelSizes.every((label) => label.visible && label.effectiveFontSize >= 10), `200%-zoom label measurements at ${viewport.width}x${viewport.height}: ${JSON.stringify(zoomedLabelSizes)}`).toBe(true)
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

test('prices and readable names remain available on tablet and 390px phone boards', async ({ game, page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await game.startGame()
  const prices = page.locator('.board .space__note')
  await expect(prices.first()).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.board .space__name')).toHaveCount(40)
  const phoneLabels = await page.locator('.board .space__name').evaluateAll((elements) => elements.map((element) => {
    const node = element as HTMLElement
    const style = getComputedStyle(node)
    const rect = node.getBoundingClientRect()
    return { visible: style.display !== 'none' && style.visibility === 'visible' && rect.width > 0 && rect.height > 0, fontSize: Number.parseFloat(style.fontSize) }
  }))
  expect(phoneLabels.every((label) => label.visible && label.fontSize >= 10), `390px phone label measurements: ${JSON.stringify(phoneLabels)}`).toBe(true)
  for (const price of await prices.all()) await expect(price).toBeVisible()
})
