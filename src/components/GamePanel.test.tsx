import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import GamePanel from './GamePanel'
import { SPACES } from '../board/spaces'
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
      onNewGame={vi.fn()}
      onRestart={vi.fn()}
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

  it('offers restart during an active game without showing confirmation until requested', () => {
    const game = createGame(['Ann', 'Bob'])
    const markup = renderPanel(game, false)

    expect(markup).toContain('>Restart</button>')
    expect(markup).not.toContain('role="alertdialog"')
    expect(markup).not.toContain('Confirm restart')
  })

  it('offers a new game action after displaying final standings', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = { ...base, phase: 'gameOver', winnerId: 0 }
    const onNewGame = vi.fn()
    const markup = renderToStaticMarkup(
      <GamePanel
        game={game}
        spaceName="GO"
        canBuy={false}
        canPayBail={false}
        canPayDebt={false}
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
        onNewGame={onNewGame}
        onRestart={vi.fn()}
      />,
    )
    expect(markup).toContain('New game')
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
    expect(markup).toContain('Bob wins!')
  })

  it('renders complete final standings with winner first and bankrupt players in reverse elimination order', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const game: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 0,
      bankruptcyOrder: [1, 2],
      owners: { 1: 0, 3: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 725 }
        : { ...player, cash: 0, bankrupt: true }),
    }

    const markup = renderPanel(game, false)
    const winnerRow = markup.indexOf('<th scope="row">Ann</th>')
    const caraRow = markup.indexOf('<th scope="row">Cara</th>')
    const bobRow = markup.indexOf('<th scope="row">Bob</th>')
    const mediterraneanPrice = SPACES[1].type === 'property' ? SPACES[1].price : 0
    const balticPrice = SPACES[3].type === 'property' ? SPACES[3].price : 0

    expect(markup).toContain('Ann wins!')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('Player</th>')
    expect(markup).toContain('Status</th>')
    expect(markup).toContain('Cash</th>')
    expect(markup).toContain('Property value</th>')
    expect(markup).toContain('Net worth</th>')
    expect(winnerRow).toBeLessThan(caraRow)
    expect(caraRow).toBeLessThan(bobRow)
    expect(markup).toContain('<td>Winner</td>')
    expect(markup).toContain('<td>Bankrupt</td>')
    expect(markup).toContain('<td>$725</td>')
    expect(markup).toContain(`<td>$${mediterraneanPrice.toLocaleString()}</td>`)
    expect(markup).toContain(`<td><strong>$${(725 + mediterraneanPrice).toLocaleString()}</strong></td>`)
    expect(markup).toContain(`<td>$${balticPrice.toLocaleString()}</td>`)
  })
})
