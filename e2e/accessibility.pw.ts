import { test, expect } from './fixtures'

type AxeResult = {
  violations: Array<{
    id: string
    impact: string | null
    nodes: Array<{ failureSummary: string | null }>
  }>
}

declare global {
  interface Window {
    axe: {
      run: (context: Document) => Promise<AxeResult>
    }
  }
}

test('setup and active game have no axe-core accessibility violations', async ({ game, page }) => {
  await page.goto('/')
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })

  const setupAudit = await page.evaluate(() => window.axe.run(document))
  expect(setupAudit.violations, JSON.stringify(setupAudit.violations, null, 2)).toEqual([])

  await game.startGame({ players: ['Alice', 'Bob'] })
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const gameAudit = await page.evaluate(() => window.axe.run(document))
  expect(gameAudit.violations, JSON.stringify(gameAudit.violations, null, 2)).toEqual([])
})
