import { test, expect } from './fixtures'

test('setup and active-game controls use the shared visual system', async ({ game, page }) => {
  await page.goto('/')

  const setupButton = page.getByRole('button', { name: /start game/i })
  await expect(setupButton).toBeVisible()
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

  const controls = page.locator('button:not(.space__details-trigger):visible')
  await expect(controls.first()).toBeVisible()
  const controlStyles = await controls.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element)
      return { radius: style.borderRadius, minHeight: Number.parseFloat(style.minHeight) }
    }),
  )
  expect(controlStyles.length).toBeGreaterThan(0)
  expect(controlStyles.every(({ radius, minHeight }) => radius !== '0px' && minHeight >= 40)).toBe(true)

  const formControls = page.locator('select:visible, input:not([type=hidden]):visible')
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
