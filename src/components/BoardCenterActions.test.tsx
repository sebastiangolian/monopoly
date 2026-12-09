import { renderToStaticMarkup } from 'react-dom/server'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import { getUi } from '../i18n/ui'
import { getDictionary } from '../i18n'
import BoardCenterActions from './BoardCenterActions'
import { getDiceRoll } from './diceRoll'

const callbacks = () => ({
  onRoll: vi.fn(),
  onEndTurn: vi.fn(),
  onBuy: vi.fn(),
  onPass: vi.fn(),
  onPayBail: vi.fn(),
  onUseJailCard: vi.fn(),
  onRollForDoubles: vi.fn(),
  onPayDebt: vi.fn(),
})

function render(game: GameState, overrides: Partial<ComponentProps<typeof BoardCenterActions>> = {}) {
  const language = overrides.language ?? 'en'
  return renderToStaticMarkup(
    <BoardCenterActions
      game={game}
      language={language}
      spaceName={overrides.spaceName ?? 'GO'}
      canBuy={overrides.canBuy ?? true}
      canPayBail={overrides.canPayBail ?? true}
      canPayDebt={overrides.canPayDebt ?? true}
      canUseJailCard={overrides.canUseJailCard ?? true}
      {...callbacks()}
      {...overrides}
    />,
  )
}

const baseGame = () => createGame(['Ann', 'Bob'])

describe('compact board-centre actions', () => {
  it('shows the active player, balance, location, dice and roll action during a normal turn', () => {
    const game = baseGame()
    const markup = render({ ...game, dice: [2, 5] })

    expect(markup).toContain('Ann')
    expect(markup).toContain('$1,500')
    expect(markup).toContain('GO')
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain(getUi('en').panel.rollDice)
    expect(markup).not.toContain(getUi('en').panel.buyProperty)
    expect((markup.match(/<button/g) ?? [])).toHaveLength(1)
  })

  it('keeps purchase decisions in the dedicated dialog instead of duplicating Buy and Pass in the board centre', () => {
    const game: GameState = { ...baseGame(), phase: 'decision' }
    const markup = render(game, { canBuy: false })

    expect(markup).toContain(getUi('en').panel.buyProperty)
    expect(markup).not.toContain(getUi('en').panel.pass)
    expect(markup).not.toContain('<button')
    expect(markup).toContain('role="status"')
  })

  it('shows the current landing space as context for a purchase decision', () => {
    const markup = render({ ...baseGame(), phase: 'decision' }, { spaceName: 'Reading Railroad' })
    expect(markup).toContain('Reading Railroad')
  })

  it('shows only the available jail options and respects eligibility flags', () => {
    const base = baseGame()
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0
        ? { ...player, inJail: true, jailFreeCards: ['chance'] }
        : player),
    }
    const markup = render(game, { canUseJailCard: true, canPayBail: false })

    expect(markup).toContain(getUi('en').panel.useJailCard)
    expect(markup).not.toContain(getUi('en').panel.payBail)
    expect(markup).toContain(getUi('en').panel.rollDoubles)
    expect((markup.match(/<button/g) ?? [])).toHaveLength(2)
  })

  it('shows bail only when the existing eligibility check permits payment', () => {
    const game: GameState = { ...baseGame(), phase: 'jail' }
    const markup = render(game, { canUseJailCard: false, canPayBail: true })
    expect(markup).toContain(getUi('en').panel.payBail)
    expect(markup).not.toContain(getUi('en').panel.useJailCard)
    expect(markup).toContain(getUi('en').panel.rollDoubles)
  })

  it('uses the actual auction bidder rather than the normal current player', () => {
    const base = baseGame()
    const game: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 5,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 1,
        currentBid: 50,
        highestBidderId: 0,
      },
    }
    const markup = render(game)

    expect(markup).toContain('Bob')
    expect(markup).not.toContain('<strong>Ann</strong>')
    expect(markup).toContain('Reading Railroad')
    // Stage 48: bid controls live only in the auction dialog, not in the board centre behind it.
    expect(markup).toContain(getUi('en').panel.propertyAuction)
    expect(markup).not.toContain(getUi('en').panel.raiseOffer)
    expect(markup).not.toContain('<input')
  })

  it('uses the debtor identity and disables settlement when payment is not affordable', () => {
    const base = baseGame()
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 125 },
    }
    const markup = render(game, { canPayDebt: false })

    expect(markup).toContain('Bob')
    expect(markup).toContain('Settle debt')
    expect(markup).toContain('disabled=""')
    expect(markup).not.toContain('<strong>Ann</strong>')
  })

  it('offers debt settlement when the existing eligibility check permits it', () => {
    const game: GameState = {
      ...baseGame(),
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 75 },
    }
    const markup = render(game, { canPayDebt: true })
    expect(markup).toContain('Settle debt')
    expect(markup).not.toContain('disabled=""')
  })

  it('shows the end-turn action and leaves trade handover and game-over decisions to their existing flows', () => {
    const base = baseGame()
    expect(render({ ...base, phase: 'endTurn' })).toContain(getDictionary('en').game.endTurn)
    expect(render({ ...base, phase: 'trade' })).toContain(getUi('en').panel.tradePassDevice)
    expect(render({ ...base, phase: 'gameOver' })).toContain(getDictionary('en').game.gameOver)
    expect(render({ ...base, phase: 'trade' })).not.toContain('<button')
    expect(render({ ...base, phase: 'gameOver' })).not.toContain('<button')
  })

  it('does not expose human actions during a computer-controlled turn', () => {
    const base = baseGame()
    const game = {
      ...base,
      players: base.players.map((player) => player.id === 1
        ? { ...player, controller: 'computer' as const }
        : player),
      current: 1,
    }
    const markup = render(game)

    expect(markup).toContain(getUi('en').computerPlayer)
    expect(markup).not.toContain(getUi('en').panel.rollDice)
    expect(markup).not.toContain('<button')
  })

  it('uses localized primary action labels in Polish and Spanish', () => {
    const game = baseGame()
    for (const language of ['pl', 'es'] as const) {
      expect(render(game, { language })).toContain(getUi(language).panel.rollDice)
    }
  })
})

describe('Stage 55 game table', () => {
  it.each([
    ['usa', 'USA'],
    ['poland', 'Polska'],
  ] as const)('shows the brand with the %s edition name and the player token', (editionId, editionName) => {
    const markup = render({ ...createGame(['Ann', 'Bob'], { editionId }) })
    expect(markup).toContain('<span class="board-center-actions__logo">Monopoly</span>')
    expect(markup).toContain(`<span class="board-center-actions__edition">${editionName}</span>`)
    expect(markup).toContain('class="board-center-actions__token"')
  })

  it('shows two blank dice before the first roll', () => {
    const markup = render({ ...baseGame(), dice: null })
    expect(markup).toContain('role="img" aria-label="Dice not rolled yet" data-rolled="false"')
    expect(markup.match(/class="die"/g)).toHaveLength(2)
    expect(markup).not.toContain('die__pip')
  })

  it('draws the rolled values as pips', () => {
    const markup = render({ ...baseGame(), dice: [2, 5] })
    expect(markup).toContain('data-rolled="true"')
    expect(markup.match(/class="die__pip"/g)).toHaveLength(7)
  })
})

describe('dice roll shown while the token moves', () => {
  it('shows the roll passed in instead of the presented game state', () => {
    const presented = { ...baseGame(), dice: [1, 1] as const }
    const html = render(presented, { diceRoll: { dice: [5, 6], rollId: 7 } })
    expect(html).toContain('data-value="5"')
    expect(html).toContain('data-value="6"')
    expect(html).not.toContain('data-value="1"')
  })

  it('reads the latest roll and its event id from a game state', () => {
    const game = {
      ...baseGame(),
      dice: [3, 4] as const,
      events: [
        { id: 2, type: 'diceRolled', playerId: 0, dice: [1, 2] },
        { id: 5, type: 'diceRolled', playerId: 1, dice: [3, 4] },
      ],
    } as unknown as GameState
    expect(getDiceRoll(game)).toEqual({ dice: [3, 4], rollId: 5 })
    expect(getDiceRoll(baseGame())).toEqual({ dice: null, rollId: 0 })
  })
})
