import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import GamePanel from './GamePanel'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'

function renderPanel(game: GameState, canPayDebt: boolean) {
  return renderToStaticMarkup(
    <GamePanel
      game={game}
      spaceName="GO"
      canBuy={false}
      canPayBail={false}
      canPayDebt={canPayDebt}
      canUseJailCard={false}
      onRoll={vi.fn()}
      onPayBail={vi.fn()}
      onPayDebt={vi.fn()}
      onDeclareBankruptcy={vi.fn()}
      onUseJailCard={vi.fn()}
      onRollForDoubles={vi.fn()}
      onBuy={vi.fn()}
      onPass={vi.fn()}
      onEndTurn={vi.fn()}
    />,
  )
}

describe('GamePanel payment queue', () => {
  it('identifies the off-turn debtor, creditor, interrupted turn and ordered obligations', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const game: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 2, creditorId: 0, amount: 25 },
      pendingPayments: [
        { debtorId: 3, creditorId: 0, amount: 40 },
        { debtorId: 1, creditorId: 0, amount: 15 },
      ],
      players: base.players.map((player) => player.id === 2 ? { ...player, cash: 0 } : player),
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain('Next player required to act:')
    expect(markup).toContain('Cara</strong> must resolve')
    expect(markup).toContain('Interrupted turn:</strong> Ann')
    expect(markup).toContain('Debtor:</strong> Cara')
    expect(markup).toContain('Creditor:</strong> Ann')
    expect(markup).toContain('Outstanding amount:</strong> $25')
    expect(markup.indexOf('Cara</strong> pays Ann — $25')).toBeLessThan(
      markup.indexOf('Dan</strong> pays Ann — $40'),
    )
    expect(markup.indexOf('Dan</strong> pays Ann — $40')).toBeLessThan(
      markup.indexOf('Bob</strong> pays Ann — $15'),
    )
  })

  it('enables settlement only when the current debtor can cover the outstanding amount', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 50 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 50 } : player),
    }

    const markup = renderPanel(game, true)
    const settleButton = markup.match(/<button[^>]*>Settle debt — \$50<\/button>/)?.[0]

    expect(settleButton).toBeDefined()
    expect(settleButton).not.toContain('disabled')
    expect(markup).not.toContain('Declare bankruptcy…')
  })

  it('renders the winner supplied by the game-over transition', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 1,
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain('Game over')
    expect(markup).toContain('Winner:</strong> Bob')
  })
})
