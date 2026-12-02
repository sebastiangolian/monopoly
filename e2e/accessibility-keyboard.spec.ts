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
          text: element?.textContent?.trim().replace(/\\s+/g, ' '),
        }
      })
      if (active.tag === 'BUTTON' && active.text === name) return
    }
    throw new Error(`Could not reach "${name}" using Tab navigation`)
  }

  await tabToButton('Start game')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Monopoly' })).toBeVisible()
  await expect(page.getByText("Ann's turn")).toBeVisible()

  await tabToButton('Roll dice')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Buy Reading Railroad ($200)' })).toBeVisible()

  await tabToButton('Buy Reading Railroad ($200)')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
  await expect(page.getByText('Reading Railroad', { exact: true }).first()).toBeVisible()

  await tabToButton('End turn')
  await page.keyboard.press('Enter')
  await expect(page.getByText("Bob's turn")).toBeVisible()
  await expect(page.getByText('Bob to roll.')).toBeVisible()
})
