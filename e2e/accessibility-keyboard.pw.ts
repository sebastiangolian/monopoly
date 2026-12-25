import { expect, test } from '@playwright/test'
import { selectors } from './selectors'

test('plays a complete Monopoly turn using real keyboard input only', async ({ page }) => {
  await page.addInitScript(() => {
    const rolls = [0.2, 0.4]
    let index = 0
    Math.random = () => rolls[index++ % rolls.length]
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible()

  async function tabToButton(name: string) {
    for (let attempt = 0; attempt < 120; attempt++) {
      await page.keyboard.press('Tab')
      const active = await page.evaluate(() => {
        const element = document.activeElement
        return {
          tag: element?.tagName,
          text: element?.textContent?.trim().replace(/\s+/g, ' '),
          ariaLabel: element?.getAttribute('aria-label'),
        }
      })
      if (active.tag === 'BUTTON' && (active.text === name || active.ariaLabel === name)) return
    }
    throw new Error(`Could not reach "${name}" using Tab navigation`)
  }

  await page.getByRole('textbox', { name: 'Player 1 name' }).fill('Ann')
  await page.getByRole('textbox', { name: 'Player 2 name' }).fill('Bob')
  await tabToButton('Start game')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()
  await expect(page.locator('.phone-status__turn')).toContainText('Ann')

  // The focus is on the next action by itself. A key pressed at once still belongs to the button before.
  await expect(page.getByRole('button', { name: 'Roll dice' })).toBeFocused()
  await page.waitForTimeout(600)
  await page.keyboard.press('Enter')
  const purchaseDialog = page.getByRole('dialog', { name: 'Buy property' })
  await expect(purchaseDialog).toBeVisible()
  await expect(purchaseDialog.getByRole('button', { name: 'Buy property' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(purchaseDialog).toHaveCount(0)
  // Since Stage 41 the game notification announces the latest event (the purchase); the roll and
  // the move are in the game log, which sits on its own tab (hidden here, so read without a role query).
  await expect(selectors.events(page)).toContainText('Ann rolled 2 + 3 = 5.')
  await expect(selectors.events(page)).toContainText('Ann moved from GO to Reading Railroad (5).')
  await expect(page.locator('.game-notification[role="status"]')).toContainText('Ann bought Reading Railroad for $200.')

  const propertyTrigger = page.getByRole('button', { name: 'Show details: Reading Railroad' })
  await propertyTrigger.focus()
  await page.keyboard.press('Enter')
  const propertyDialog = page.getByRole('dialog', { name: 'Reading Railroad' })
  await expect(propertyDialog).toBeVisible()
  await expect(propertyDialog).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Close property details' })).toBeFocused()
  // Shift+Tab wraps within the dialog: from its first control to the last one.
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: /^Next property/ })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(propertyDialog).toBeHidden()
  await expect(propertyTrigger).toBeFocused()

  await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
  await page.getByRole('tab', { name: 'Properties' }).click()
  await expect(page.getByRole('tabpanel', { name: 'Properties' }).getByText('Reading Railroad', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Game', exact: true }).click()

  await tabToButton('End turn')
  await page.waitForTimeout(600)
  await page.keyboard.press('Enter')
  await expect(page.locator('.phone-status__turn')).toContainText('Bob')
  await expect(page.getByRole('status')).toContainText('Turn ended. Bob is next.')

  // Stage 56: Restart lives in the header's Settings menu.
  await tabToButton('Settings')
  await page.keyboard.press('Enter')
  await tabToButton('New game')
  await page.keyboard.press('Enter')
  const restartDialog = page.getByRole('alertdialog', { name: 'Start a new game?' })
  await expect(restartDialog).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Keep it for later' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Delete this game' })).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(restartDialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused()
})
