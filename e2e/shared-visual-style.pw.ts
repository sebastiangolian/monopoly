import { test, expect } from './fixtures'

test('setup and active-game controls use the shared visual system', async ({ game, page }) => {
  await page.goto('/')

  const setupButton = page.getByRole('button', { name: /start game/i })
  await expect(setupButton).toBeVisible()
  await page.keyboard.press('Tab')
  const focusedOutline = await page.locator(':focus').evaluate((element) => getComputedStyle(element).outlineWidth)
  expect(Number.parseFloat(focusedOutline)).toBeGreaterThanOrEqual(2)

  const disabledState = await page.evaluate(() => {
    const enabled = document.createElement('button')
    enabled.className = 'button--primary'
    const disabled = document.createElement('button')
    disabled.className = 'button--primary'
    disabled.disabled = true
    document.body.append(enabled, disabled)
    const enabledStyle = getComputedStyle(enabled)
    const disabledStyle = getComputedStyle(disabled)
    const result = {
      enabledBackground: enabledStyle.backgroundColor,
      disabledBackground: disabledStyle.backgroundColor,
      enabledText: enabledStyle.color,
      disabledText: disabledStyle.color,
    }
    enabled.remove()
    disabled.remove()
    return result
  })
  expect(disabledState.disabledBackground).not.toBe(disabledState.enabledBackground)
  expect(disabledState.disabledText).not.toBe(disabledState.enabledText)
  const setupButtonStyle = await setupButton.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      radius: style.borderRadius,
      fontFamily: style.fontFamily,
      minHeight: Number.parseFloat(style.minHeight),
      background: style.backgroundColor,
    }
  })
  expect(setupButtonStyle.radius).not.toBe('0px')
  expect(setupButtonStyle.fontFamily).not.toBe('')
  expect(setupButtonStyle.minHeight).toBeGreaterThanOrEqual(40)

  await game.startGame({ players: ['Alice', 'Bob'] })

  const controls = page.locator('.mobile-action-bar button:visible, .header button:visible, .mobile-panel-tabs button:visible')
  await expect(controls.first()).toBeVisible()
  const controlStyles = await controls.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element)
      return { name: element.textContent, radius: style.borderRadius, height: element.getBoundingClientRect().height }
    }),
  )
  expect(controlStyles.length).toBeGreaterThan(0)
  expect(controlStyles.filter(({ height }) => height < 40)).toEqual([])
  await expect(page.locator('.mobile-action-bar button').first()).not.toHaveCSS('border-radius', '0px')

  await page.locator('.header__settings-button').click()

  const formControls = page.locator('select:visible, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):visible')
  expect(await formControls.count()).toBeGreaterThan(0)
  for (const control of await formControls.all()) {
    const style = await control.evaluate((element) => getComputedStyle(element))
    expect(style.borderRadius).not.toBe('0px')
    expect(Number.parseFloat(style.minHeight)).toBeGreaterThanOrEqual(24)
  }
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`space details dialog uses shared surface styles at ${viewport.width}x${viewport.height}`, async ({ game, page }) => {
    await page.setViewportSize(viewport)
    await game.startGame({ players: ['Alice', 'Bob'] })
    await page.locator('.space__details-trigger').first().click()

    const dialog = page.locator('.space-dialog')
    await expect(dialog).toBeVisible()
    const style = await dialog.evaluate((element) => {
      const computed = getComputedStyle(element)
      return {
        radius: computed.borderRadius,
        background: computed.backgroundColor,
        shadow: computed.boxShadow,
      }
    })
    expect(style.radius).not.toBe('0px')
    expect(style.background).toBe('rgb(255, 255, 255)')
    expect(style.shadow).not.toBe('none')
  })
}
