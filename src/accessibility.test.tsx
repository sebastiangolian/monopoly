import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import axe from 'axe-core'
import App from './App'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Setup from './components/Setup'
import { createGame } from './game/rules'

async function audit(markup: string) {
  const dom = new JSDOM(markup, { pretendToBeVisual: true })
  const result = await axe.run(dom.window.document)
  dom.window.close()
  return result.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
}

function renderGameScreen() {
  const game = createGame(['Ann', 'Bob'])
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
  it('has no serious or critical axe violations on the new-game screen', async () => {
    const markup = renderToStaticMarkup(
      <main><Setup onStart={() => {}} /></main>,
    )
    expect(await audit(markup)).toEqual([])
  })

  it('has no serious or critical axe violations on the main game screen', async () => {
    expect(await audit(renderGameScreen())).toEqual([])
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
