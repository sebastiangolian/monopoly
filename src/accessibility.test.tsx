import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Setup from './components/Setup'
import { createGame } from './game/rules'

async function audit(markup: string) {
  // These audit-only dependencies are installed by the dedicated GitHub Actions workflow.
  // @ts-expect-error jsdom is an optional CI-only dependency
  const { JSDOM } = await import('jsdom')
  const dom = new JSDOM(markup, { pretendToBeVisual: true })
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Node: dom.window.Node,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  })
  // @ts-expect-error axe-core is an optional CI-only dependency
  const { default: axe } = await import('axe-core')
  const result = await axe.run(dom.window.document)
  dom.window.close()
  for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'getComputedStyle']) {
    Reflect.deleteProperty(globalThis, key)
  }
  return result.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
}

function renderGameScreen(game = createGame(['Ann', 'Bob'])) {
  return renderToStaticMarkup(
    <main>
      <Board game={game}>
        <GamePanel
          game={game}
          spaceName="GO"
          canBuy={false}
          canPayBail={false}
          canPayDebt={false}
          canUseJailCard={false}
          onRoll={() => {}}
          onPayBail={() => {}}
          onPayDebt={() => {}}
          onDeclareBankruptcy={() => {}}
          onUseJailCard={() => {}}
          onRollForDoubles={() => {}}
          onBuy={() => {}}
          onPass={() => {}}
          onAuctionBid={() => {}}
          onAuctionDropOut={() => {}}
          onEndTurn={() => {}}
          onMortgage={() => {}}
          onUnmortgage={() => {}}
          onBuildHouse={() => {}}
          onBuildHotel={() => {}}
          onSellBuilding={() => {}}
          onNewGame={() => {}}
          onRestart={() => {}}
        />
      </Board>
    </main>,
  )
}

describe('accessibility audit', () => {
  const axeAudit = it.skipIf(!import.meta.env.VITE_AXE_AUDIT)
  axeAudit('has no serious or critical axe violations on the new-game screen', async () => {
    const markup = renderToStaticMarkup(
      <main><Setup onStart={() => {}} /></main>,
    )
    expect(await audit(markup)).toEqual([])
  })

  axeAudit('has no serious or critical axe violations on the main game screen', async () => {
    expect(await audit(renderGameScreen())).toEqual([])
  })

  axeAudit('has no serious or critical axe violations in the trade handover dialog', async () => {
    const base = createGame(['Ann', 'Bob'])
    const game = {
      ...base,
      phase: 'trade' as const,
      trade: {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 100, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderGameScreen(game)
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(await audit(markup)).toEqual([])
  })

  it('keeps game actions keyboard-operable and screen-reader status available', () => {
    const markup = renderGameScreen()
    expect(markup).toContain('aria-label="Available actions"')
    expect(markup).toContain('aria-live="polite"')
    expect(markup).toContain('aria-atomic="true"')
    expect(markup).toMatch(/<button type="button"[^>]*>Roll dice<\/button>/)
    expect(markup).toContain('aria-label="Monopoly board with 40 spaces arranged clockwise"')
  })

  it('labels the player-count selector and player-name inputs', () => {
    const markup = renderToStaticMarkup(<Setup onStart={() => {}} />)
    expect(markup).toContain('<label>Players')
    expect(markup).toContain('aria-label="Player 1 name"')
    expect(markup).toContain('aria-label="Player 2 name"')
  })
})
