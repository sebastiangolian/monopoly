import { renderToStaticMarkup } from 'react-dom/server'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import { getUi } from '../i18n/ui'
import BoardCenterActions from './BoardCenterActions'

function render(game: GameState, overrides: Partial<ComponentProps<typeof BoardCenterActions>> = {}) {
  const language = overrides.language ?? 'en'
  return renderToStaticMarkup(
    <BoardCenterActions
      game={game}
      language={language}
      spaceName="GO"
      canBuy
      canPayBail
      canUseJailCard
      onRoll={vi.fn()}
      onPayBail={vi.fn()}
      onUseJailCard={vi.fn()}
      onRollForDoubles={vi.fn()}
      onBuy={vi.fn()}
      onPass={vi.fn()}
      onEndTurn={vi.fn()}
      onNewGame={vi.fn()}
      {...overrides}
    />,
  )
}

describe('compact board-centre actions', () => {
  it('shows the active player, balance and only the roll action during a normal turn', () => {
    const game = createGame(['Ann', 'Bob'])
    const markup = render(game)

    expect(markup).toContain('Ann')
    expect(markup).toContain('$1,500')
    expect(markup).toContain('GO')
    expect(markup).toContain(getUi('en').panel.rollDice)
    const withDice = render({ ...game, dice: [2, 5] })
    expect(withDice).toContain('aria-label="Dice: 2 and 5, total 7"')
    expect(markup).not.toContain(getUi('en').panel.buyProperty)
    expect((markup.match(/<button/g) ?? [])).toHaveLength(1)
  })

  it('shows purchase and pass actions only during a property decision', () => {
    const game = { ...createGame(['Ann', 'Bob']), phase: 'decision' as const }
    const markup = render(game, { canBuy: false })

    expect(markup).toContain(getUi('en').panel.buyProperty)
    expect(markup).toContain(getUi('en').panel.pass)
    expect(markup).toContain('disabled=""')
    expect((markup.match(/<button/g) ?? [])).toHaveLength(2)
  })

  it('includes the active property name and edition price in the purchase action', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    expect(render(game)).toContain('Buy property Reading Railroad ($200)')
  })

  it.each(['auction', 'debt'] as const)('does not show ordinary primary actions during %s', (phase) => {
    const game = { ...createGame(['Ann', 'Bob']), phase }
    expect(render(game)).not.toContain('<button')
  })

  it('shows only jail actions available to the active player', () => {
    const game: GameState = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail',
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, jailFreeCards: ['chance' as const] } : player),
    }
    const markup = render(game)

    expect(markup).toContain(getUi('en').panel.payBail)
    expect(markup).toContain(getUi('en').panel.useJailCard)
    expect(markup).toContain(getUi('en').panel.rollDoubles)
    expect((markup.match(/<button/g) ?? [])).toHaveLength(3)
  })

  it('uses the localized primary action labels in Polish and Spanish', () => {
    const game = createGame(['Ann', 'Bob'])
    for (const language of ['pl', 'es'] as const) {
      expect(render(game, { language })).toContain(getUi(language).panel.rollDice)
    }
  })

  it('does not expose human actions during a computer-controlled turn', () => {
    const base = createGame(['Ann', 'Bot'])
    const game = {
      ...base,
      players: base.players.map((player) => player.id === 0
        ? player
        : { ...player, controller: 'computer' as const }),
      current: 1,
    }
    const markup = render(game)

    expect(markup).toContain(getUi('en').computerPlayer)
    expect(markup).not.toContain(getUi('en').panel.rollDice)
    expect(markup).not.toContain('<button')
  })

  it('shows the end-turn and game-over actions in their respective phases', () => {
    const base = createGame(['Ann', 'Bob'])
    expect(render({ ...base, phase: 'endTurn' })).toContain(getUi('en').panel.endTurn)
    expect(render({ ...base, phase: 'gameOver' })).toContain('New game')
  })
})
