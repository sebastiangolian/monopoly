import { selectComputerSpeed } from './helpers'
import { expect, test } from './fixtures'
import { selectors } from './selectors'

async function configureControllers(page: import('@playwright/test').Page, computers: number) {
  await page.locator('input[name="player-controller-0"][value="human"]').check()
  for (let index = 1; index <= computers; index++) {
    await page.locator(`input[name="player-controller-${index}"][value="computer"]`).check()
  }
  await selectors.textbox(page, 'Player 1 name').fill('Alice')
  for (let index = 1; index <= computers; index++) {
    await selectors.textbox(page, `Player ${index + 1} name`).fill(['Bob', 'Cara', 'Dan'][index - 1])
  }
}

async function finishHumanRoll(page: import('@playwright/test').Page) {
  await selectors.button(page, /^(Roll dice|Roll again)$/).click()
  // Landing decisions are intentionally deferred until the token animation settles.
  const movingToken = page.locator('.token--moving')
  await expect(movingToken).toHaveCount(1, { timeout: 5_000 })
  await expect(movingToken).toHaveCount(0, { timeout: 10_000 })
  const purchase = page.getByRole('dialog', { name: 'Buy property' })
  if (await purchase.isVisible().catch(() => false)) {
    await purchase.getByRole('button', { name: /Buy property|Pass/ }).first().click()
  }
  const decision = page.getByRole('dialog', { name: /decision|auction/i })
  if (await decision.isVisible().catch(() => false)) {
    const action = decision.getByRole('button').first()
    if (await action.isVisible().catch(() => false)) await action.click()
  }
  await expect(selectors.button(page, 'End turn')).toBeVisible({ timeout: 5_000 })
  await selectors.button(page, 'End turn').click()
}

test.describe('Stage 40 computer turn experience', () => {
  test.use({ e2eConfig: { dice: [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2] } })
  test('runs one human turn followed by three computer turns at Fast speed without further input', async ({ game, page }) => {
    await page.goto('/')
    for (let added = 2; added < 4; added++) await page.getByRole('button', { name: 'Add player' }).click()
    await configureControllers(page, 3)
    await selectors.button(page, 'Start game').click()
    await selectComputerSpeed(page, 'fast')
    await finishHumanRoll(page)

    await expect(selectors.turn(page)).toContainText("Alice's turn", { timeout: 30_000 })
    await expect(selectors.events(page)).toContainText('Bob', { timeout: 5_000 })
    await expect(selectors.events(page)).toContainText('Cara')
    await expect(selectors.events(page)).toContainText('Dan')
    await expect(page.locator('.header__computer-speed select')).toHaveValue('fast')
    const save = await page.evaluate(() => JSON.parse(localStorage.getItem('monopoly.game.save') ?? 'null'))
    expect(save?.game?.players).toHaveLength(4)
    expect(save?.game?.events?.length).toBeGreaterThan(5)
  })

  test('pause prevents further computer transitions and reload resumes the saved turn', async ({ game, page }) => {
    await page.goto('/')
    await configureControllers(page, 1)
    await selectors.button(page, 'Start game').click()
    await selectComputerSpeed(page, 'slow')
    await finishHumanRoll(page)

    await expect(page.locator('.mobile-action-bar__status')).toContainText('Bob is thinking', { timeout: 5_000 })
    await page.getByRole('button', { name: 'Pause computer' }).click()
    await expect(page.getByRole('button', { name: 'Resume computer' })).toHaveAttribute('aria-pressed', 'true')
    const before = await page.locator('.game-log__entries').innerText()
    await page.waitForTimeout(1_500)
    await expect(page.locator('.game-log__entries')).toHaveText(before)

    await page.reload()
    await expect(page.getByRole('button', { name: 'Resume game' })).toBeVisible()
    await page.getByRole('button', { name: 'Resume game' }).click()
    await expect(selectors.turn(page)).toContainText("Alice's turn", { timeout: 20_000 })
    await expect(selectors.events(page)).toContainText('Bob')
  })

  test('skip resolves all computer turns to the next human and is reachable on mobile', async ({ game, page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    for (let added = 2; added < 4; added++) await page.getByRole('button', { name: 'Add player' }).click()
    await configureControllers(page, 3)
    await selectors.button(page, 'Start game').click()
    await finishHumanRoll(page)

    await expect(page.locator('.mobile-action-bar__status')).toContainText('is thinking')
    const skip = page.locator('.mobile-action-bar').getByRole('button', { name: 'Skip to my turn' })
    await expect(skip).toBeVisible()
    await skip.click()
    await expect(selectors.turn(page)).toContainText("Alice's turn", { timeout: 5_000 })
    await expect(page.locator('.mobile-action-bar')).toBeVisible()
    await expect(page.locator('.mobile-action-bar').getByRole('button', { name: 'Roll dice' })).toBeVisible()
  })

  test('mobile computer controls are keyboard-operable and the active game passes axe', async ({ game, page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await configureControllers(page, 1)
    await selectors.button(page, 'Start game').click()
    await finishHumanRoll(page)

    // On a phone the speed is in the Settings menu.
    await page.getByRole('button', { name: 'Settings' }).click()
    const speed = page.getByLabel('Computer turn speed')
    await expect(speed).toBeVisible()
    await speed.focus()
    await page.keyboard.press('ArrowDown')
    await expect(speed).toBeFocused()
    await page.keyboard.press('Escape')
    const pause = page.locator('.mobile-action-bar').getByRole('button', { name: 'Pause computer' })
    await pause.focus()
    await expect(pause).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('.panel__computer-thinking')).toHaveAttribute('data-paused', 'true')

    // Half-faded notices have too little contrast: wait until everything stands still.
    await expect(page.locator('.game-notification')).toHaveCount(0, { timeout: 10_000 })
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity).length)).toBe(0)
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const audit = await page.evaluate(() => window.axe.run(document))
    expect(audit.violations, JSON.stringify(audit.violations, null, 2)).toEqual([])
  })
})
