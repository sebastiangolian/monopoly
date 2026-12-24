import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import TradeProposalForm from './TradeProposalForm'
import { SPACES } from '../board/spaces'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'

const index = (name: string) => SPACES.findIndex((space) => space.name === name)

function render(game: GameState, proposerId = 0, language: Language = 'en') {
  return renderToStaticMarkup(
    <TradeProposalForm game={game} language={language} proposerId={proposerId} onSubmit={vi.fn()} onClose={vi.fn()} />,
  ).replaceAll('\u00ad', '')
}

describe('trade proposal form', () => {
  it('is a labelled modal dialog with a close button and both asset directions', () => {
    const markup = render(createGame(['Ann', 'Bob']))
    expect(markup).toContain('role="dialog" aria-modal="true" aria-labelledby="trade-create-heading"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('class="mobile-game-sheet__close"')
    expect(markup).toContain('role="radiogroup" aria-labelledby="trade-recipient-label"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })

  it.each([
    ['en', 'No properties to offer.', 'Choose a player to see what you can ask for.'],
    ['pl', 'Brak nieruchomości do zaoferowania.', 'Wybierz gracza, aby zobaczyć, o co możesz poprosić.'],
    ['es', 'No tienes propiedades para ofrecer.', 'Elige un jugador para ver qué puedes pedir.'],
  ] as const)('shows short empty-state sentences instead of empty headings in %s', (language, noOffer, choosePlayer) => {
    const markup = render(createGame(['Ann', 'Bob', 'Cid']), 0, language)
    expect(markup).toContain(noOffer)
    expect(markup).toContain(choosePlayer)
    // Jail card groups appear only when the player has cards, so no heading is left empty.
    expect(markup).not.toMatch(/trade-form__group-title">(Jail Free cards|Karty|Tarjetas)/)
  })

  it('every group title is a block heading, so labels are never glued together', () => {
    const markup = render(createGame(['Ann', 'Bob']))
    expect(markup).toContain('<h3 class="trade-form__group-title">Properties</h3>')
    expect(markup).toContain('<h3 class="trade-form__group-title">Properties requested</h3>')
    expect(markup).not.toMatch(/<span>(Properties|Jail Free cards)/)
  })

  it('lists the proposer properties as chips in colour-group order, railroads and utilities last', () => {
    const base = createGame(['Ann', 'Bob'])
    const owned = [index('Electric Company'), index('Reading Railroad'), index('Boardwalk'), index('Baltic Avenue'), index('Oriental Avenue')]
    const markup = render({ ...base, owners: Object.fromEntries(owned.map((space) => [space, 0])) })
    const order = ['Baltic Avenue', 'Oriental Avenue', 'Boardwalk', 'Reading Railroad', 'Electric Company']
      .map((name) => markup.indexOf(name))
    expect(order.every((position) => position > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(markup).toContain('trade-form__swatch space--group-brown')
    expect(markup).toContain('trade-form__swatch trade-form__swatch--plain')
  })

  it('offers the debtor assets during a debt', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      owners: { [index('Baltic Avenue')]: 1, [index('Boardwalk')]: 0 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 40, jailFreeCards: ['chance'] as const } : player),
    }
    const markup = render(game, 1)
    expect(markup).toContain('Cash (available: $40)')
    expect(markup).toContain('Baltic Avenue')
    // The creditor's street is on the other side of the offer.
    expect(markup.slice(0, markup.indexOf('You receive'))).not.toContain('Boardwalk')
    expect(markup.slice(markup.indexOf('You receive'))).toContain('Boardwalk')
    expect(markup).toContain('<h3 class="trade-form__group-title">Jail Free cards</h3>')
    expect(markup).not.toMatch(/type="radio"[^>]*value="1"/)
  })

  it('chooses the only possible partner and lists every other player who is still in the game', () => {
    expect(render(createGame(['Ann', 'Bob']))).toMatch(/type="radio"[^>]*checked=""[^>]*value="1"|value="1"[^>]*checked=""/)

    const base = createGame(['Ann', 'Bob', 'Cid', 'Dee'])
    const markup = render({ ...base, players: base.players.map((player) => player.id === 3 ? { ...player, bankrupt: true } : player) })
    expect(markup.match(/type="radio"/g)).toHaveLength(2)
    expect(markup).not.toContain('checked=""')
  })

  it('keeps streets of a colour group with buildings out of the offer', () => {
    const game = createGame(['Ann', 'Bob'])
    game.owners = { [index('Baltic Avenue')]: 0, [index('Mediterranean Avenue')]: 0, [index('Reading Railroad')]: 0 }
    game.buildings = { [index('Baltic Avenue')]: 1 }
    const markup = render(game)
    expect(markup.match(/<input type="checkbox" disabled=""/g)).toHaveLength(2)
    expect(markup).toContain('aria-label="Its colour group has buildings"')
  })
})
