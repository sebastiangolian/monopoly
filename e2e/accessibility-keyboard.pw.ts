import { expect, test } from '@playwright/test'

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
  await expect(page.locator('.panel__turn')).toContainText("Ann's turn")

  await tabToButton('Roll dice')
  await page.keyboard.press('Enter')
  const purchaseDialog = page.getByRole('dialog', { name: 'Buy property' })
  await expect(purchaseDialog).toBeVisible()
  await expect(purchaseDialog.getByRole('button', { name: 'Buy property' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(purchaseDialog).toHaveCount(0)
  // The live region announces only the latest event (the move); the roll is in the visible game log.
  await expect(page.getByRole('list', { name: 'Game events in chronological order' })).toContainText('Ann rolled 2 + 3 = 5.')
  await expect(page.getByRole('status')).toContainText('Ann moved from GO to Reading Railroad (5).')

  const propertyTrigger = page.getByRole('button', { name: 'Show details: Reading Railroad' })
  await propertyTrigger.focus()
  await page.keyboard.press('Enter')
  const propertyDialog = page.getByRole('dialog', { name: 'Reading Railroad' })
  await expect(propertyDialog).toBeVisible()
  await expect(propertyDialog).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Close property details' })).toBeFocused()
  // Shift+Tab wraps within the dialog; its only control keeps the focus.
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Close property details' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(propertyDialog).toBeHidden()
  await expect(propertyTrigger).toBeFocused()

  await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
  await page.getByRole('tab', { name: 'Properties' }).click()
  await expect(page.getByRole('tabpanel', { name: 'Properties' }).getByText('Reading Railroad', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Game', exact: true }).click()

  await tabToButton('End turn')
  await page.keyboard.press('Enter')
  await expect(page.locator('.panel__turn')).toContainText("Bob's turn")
  await expect(page.getByRole('status')).toContainText('Turn ended. Bob is next.')

  await tabToButton('Restart')
  await page.keyboard.press('Enter')
  const restartDialog = page.getByRole('alertdialog', { name: 'Restart game?' })
  await expect(restartDialog).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Confirm restart' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Confirm restart' })).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(restartDialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Restart' })).toBeFocused()
})
