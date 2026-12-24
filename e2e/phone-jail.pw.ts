import { test, expect } from './fixtures'

// The Jail sheet shows the tries for doubles as dice instead of a paragraph.

test.use({
  viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true,
  // The first player goes to Jail, the second pays Income Tax, then the first fails to roll doubles and the second visits Jail.
  e2eConfig: { dice: [1, 2, 1, 3, 1, 2, 2, 4], playerPositions: [27, 0] },
})

test('a failed try is crossed off', async ({ game, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await game.startGame()
  const action = page.locator('.mobile-action-bar__actions > button').first()
  const jail = page.locator('[data-game-sheet="jail"]')
  for (let step = 0; step < 4; step++) await action.tap()
  await expect(jail).toContainText('Tries for doubles: 3 of 3')
  await expect(jail.locator('.panel__jail-dice .is-used')).toHaveCount(0)

  await jail.getByRole('button', { name: 'Roll for doubles' }).tap()
  await expect(jail).toHaveCount(0)
  while (await jail.count() === 0) await action.tap()
  await expect(jail).toContainText('Tries for doubles: 2 of 3')
  await expect(jail.locator('.panel__jail-dice .is-used')).toHaveCount(1)
})
