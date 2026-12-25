import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import GameNotifications from './components/GameNotifications'
import Setup from './components/Setup'
import { buy, createGame, endTurn, rollAndMove } from './game/rules'
import { SPACES } from './board/spaces'

let auditDom: any
let axeRunner: any

async function audit(markup: string) {
  // @ts-ignore optional CI-only audit dependency
  const { JSDOM } = await import(/* @vite-ignore */ 'jsdom')
  auditDom ??= new JSDOM('<!doctype html><html lang="en"><head><title>Monopoly</title></head><body></body></html>', {
    pretendToBeVisual: true,
  })
  const { document } = auditDom.window
  document.body.innerHTML = markup
  Object.assign(globalThis, {
    window: auditDom.window,
    document,
    Node: auditDom.window.Node,
    Element: auditDom.window.Element,
    HTMLElement: auditDom.window.HTMLElement,
    MutationObserver: auditDom.window.MutationObserver,
    getComputedStyle: auditDom.window.getComputedStyle.bind(auditDom.window),
  })
  // @ts-ignore optional CI-only audit dependency
  const { default: axe } = await import(/* @vite-ignore */ 'axe-core')
  axeRunner ??= axe
  const result = await axeRunner.run(document, { rules: { 'color-contrast': { enabled: false } } })
  return result.violations.filter((violation: { impact?: string }) => violation.impact === 'serious' || violation.impact === 'critical')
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
      <GameNotifications game={game} language="en" />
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


  const jsdomAudit = it.skipIf(!import.meta.env.VITE_AXE_AUDIT)
  jsdomAudit('plays a complete Monopoly turn using keyboard activation only', async () => {
    // JSDOM does not implement the browser's native Enter-to-click default action,
    // so the test dispatches Enter and then the resulting native button click.
    // @ts-ignore optional CI-only audit dependency
    const { JSDOM } = await import(/* @vite-ignore */ 'jsdom')
    const dom = new JSDOM('<!doctype html><html lang="en"><head><title>Monopoly</title></head><body><div id="root"></div></body></html>', {
      pretendToBeVisual: true,
      url: 'https://monopoly.test/',
    })
    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      Node: dom.window.Node,
      Element: dom.window.Element,
      HTMLElement: dom.window.HTMLElement,
      MutationObserver: dom.window.MutationObserver,
      getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
      IS_REACT_ACT_ENVIRONMENT: true,
    })
    function KeyboardGame() {
      const [game, setGame] = useState(() => createGame(['Ann', 'Bob']))
      const player = game.players[game.current]
      const noop = () => {}
      return (
        <GamePanel
          game={game}
          spaceName={SPACES[player.position].name}
          canBuy={game.phase === 'decision'}
          canPayBail={false}
          canPayDebt={false}
          canUseJailCard={false}
          onRoll={() => setGame((current) => rollAndMove(current, [2, 3]))}
          onPayBail={noop}
          onPayDebt={noop}
          onDeclareBankruptcy={noop}
          onUseJailCard={noop}
          onRollForDoubles={noop}
          onBuy={() => setGame(buy)}
          onPass={noop}
          onAuctionBid={noop}
          onAuctionDropOut={noop}
          onEndTurn={() => setGame(endTurn)}
          onMortgage={noop}
          onUnmortgage={noop}
          onBuildHouse={noop}
          onBuildHotel={noop}
          onSellBuilding={noop}
          onNewGame={noop}
          onRestart={noop}
        />
      )
    }
    const root = createRoot(document.getElementById('root')!)
    await act(async () => root.render(<KeyboardGame />))

    async function activate(label: string) {
      const button = Array.from(document.querySelectorAll('button'))
        .find((candidate) => candidate.textContent?.trim().startsWith(label))
      expect(button, `Expected keyboard action: ${label}`).toBeDefined()
      button!.focus()
      expect(document.activeElement).toBe(button)
      await act(async () => {
        button!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        button!.click()
      })
    }

    try {
      await activate('Roll dice')
      expect(document.body.textContent).toContain('Buy property')
      await activate('Buy property')
      expect(document.body.textContent).toContain('End turn')
      await activate('End turn')
      expect(document.querySelector('.mobile-action-bar__status')?.textContent).toContain('Bob')
      expect(document.body.textContent).toContain('Bob is next.')
    } finally {
      await act(async () => root.unmount())
      dom.window.close()
      for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'getComputedStyle', 'IS_REACT_ACT_ENVIRONMENT']) {
        Reflect.deleteProperty(globalThis, key)
      }
    }
  })

  const keyboardAudit = it.skipIf(!import.meta.env.VITE_AXE_AUDIT)
  keyboardAudit('traps focus in the restart dialog and restores it after Escape', async () => {
    // @ts-ignore optional CI-only audit dependency
    const { JSDOM } = await import(/* @vite-ignore */ 'jsdom')
    const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
      pretendToBeVisual: true,
    })
    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      Node: dom.window.Node,
      Element: dom.window.Element,
      HTMLElement: dom.window.HTMLElement,
      MutationObserver: dom.window.MutationObserver,
      getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
      IS_REACT_ACT_ENVIRONMENT: true,
    })
    // JSDOM has no layout, so nothing would count as visible.
    Object.defineProperty(dom.window.Element.prototype, 'checkVisibility', { value: () => true })
    const container = dom.window.document.getElementById('root')!
    const root = createRoot(container)
    const game = createGame(['Ann', 'Bob'])
    const noop = () => {}
    // Stage 56: Restart is chosen in the header's Settings menu, which bumps restartRequest.
    const trigger = dom.window.document.createElement('button')
    trigger.className = 'header__settings-button'
    trigger.textContent = 'Settings'
    dom.window.document.body.prepend(trigger)
    trigger.focus()
    const panel = (restartRequest: number) => (
        <GamePanel
          game={game}
          spaceName="GO"
          canBuy={false}
          canPayBail={false}
          canPayDebt={false}
          canUseJailCard={false}
          onRoll={noop}
          onPayBail={noop}
          onPayDebt={noop}
          onDeclareBankruptcy={noop}
          onUseJailCard={noop}
          onRollForDoubles={noop}
          onBuy={noop}
          onPass={noop}
          onAuctionBid={noop}
          onAuctionDropOut={noop}
          onEndTurn={noop}
          onMortgage={noop}
          onUnmortgage={noop}
          onBuildHouse={noop}
          onBuildHotel={noop}
          onSellBuilding={noop}
          onNewGame={noop}
          onRestart={noop}
          restartRequest={restartRequest}
        />
    )
    await act(async () => { root.render(panel(0)) })
    await act(async () => { root.render(panel(1)) })
    expect(container.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(document.activeElement?.textContent).toBe('Cancel')
    await act(async () => {
      document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    })
    expect(document.activeElement?.textContent).toBe('Delete this game')
    await act(async () => {
      document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))
    })
    expect(document.activeElement?.textContent).toBe('Cancel')
    await act(async () => {
      document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    await act(async () => root.unmount())
    dom.window.close()
    for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'getComputedStyle', 'IS_REACT_ACT_ENVIRONMENT']) {
      Reflect.deleteProperty(globalThis, key)
    }
  })

  it('keeps game actions keyboard-operable and screen-reader status available', () => {
    const markup = renderGameScreen()
    expect(markup).toContain('aria-label="Available actions"')
    expect(markup).toContain('aria-live="polite"')
    expect(markup).toContain('aria-atomic="true"')
    expect(markup).toMatch(/<button type="button"[^>]*>Roll dice<\/button>/)
    expect(markup).toContain('aria-label="Monopoly board with 40 spaces arranged clockwise"')
  })

  it('labels the player list, the Add player control and the player-name inputs', () => {
    const markup = renderToStaticMarkup(<Setup onStart={() => {}} />)
    expect(markup).toContain('<legend>Players</legend>')
    expect(markup).toContain('Add player</button>')
    expect(markup).toContain('aria-label="Player 1 name"')
    expect(markup).toContain('aria-label="Player 2 name"')
  })
})
