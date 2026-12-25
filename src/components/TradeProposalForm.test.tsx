import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import TradeProposalForm from './TradeProposalForm'
import { SPACES } from '../board/spaces'
import { advanceComputerState } from '../game/ai/driver'
import { counterTrade, createGame, getCounterTable, proposeTrade } from '../game/rules'
import type { GameState, TradeAssets } from '../game/state'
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

describe('the form for a counter-offer', () => {
  /** Ann, a computer, has made an offer to Bob, who answers with these terms. */
  const renderCounter = (game: GameState, offer: TradeAssets, request: TradeAssets) => renderToStaticMarkup(
    <TradeProposalForm game={getCounterTable(game)!} language="en" proposerId={1} counter={{ game, partnerId: 0, offer, request }} onSubmit={vi.fn()} onClose={vi.fn()} />,
  )

  it('promises just what the computer answers, also near the end of a game with a round limit', () => {
    let seed = 11
    const random = (limit: number) => { seed = (seed * 48271) % 2147483647; return seed % limit }
    const spaces = [1, 3, 5, 6, 8, 9, 12, 15, 16, 18, 19, 25]
    const answers = { yes: 0, no: 0 }
    for (let round = 0; round < 400; round++) {
      const base = createGame(['Ann', 'Bob', 'Cid'])
      const owners = Object.fromEntries(spaces.map((space) => [space, random(3)]))
      const pick = (owner: number): TradeAssets => ({ cash: random(2) ? random(500) : 0, properties: spaces.filter((space) => owners[space] === owner && !random(3)), jailFreeCards: [] })
      const game = proposeTrade({
        ...base, owners, phase: 'endTurn', firstPlayer: random(3), ...(random(2) && { roundLimit: 20, round: 16 + random(5) }),
        players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer', difficulty: (['easy', 'normal', 'hard'] as const)[random(3)] } : player),
      } as GameState, 0, 1, pick(0), pick(1))
      if (game.phase !== 'trade') continue
      const own = game.trade!
      const [offer, request] = random(3) ? [pick(1), pick(0)] : [{ ...own.request }, { ...own.offer, cash: Math.max(0, own.offer.cash + random(60) - 30) }]
      const countered = counterTrade(game, offer, request)
      if (countered === game) continue
      const after = countered.phase === 'trade' ? advanceComputerState(countered, () => 0.5) : countered
      const accepted = after.events!.at(-1)!.type !== 'trade' || (after.events!.at(-1) as { action?: string }).action !== 'rejected'
      expect(renderCounter(game, offer, request).includes('likes this offer'), JSON.stringify({ own, offer, request })).toBe(accepted)
      answers[accepted ? 'yes' : 'no']++
    }
    expect(answers.yes).toBeGreaterThan(40)
    expect(answers.no).toBeGreaterThan(40)
  })

  it('never advises to take less than the computer has offered itself', () => {
    const base = createGame(['Ann', 'Bob'])
    const game = advanceComputerState({
      ...base, phase: 'endTurn', owners: { 6: 0, 8: 0, 9: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer', difficulty: 'hard' } : player),
    }, () => 0.5)
    const { offer, request } = game.trade!
    expect(renderCounter(game, request, offer)).toContain('likes this offer')
    const greedy = renderCounter(game, request, { ...offer, cash: offer.cash + 300 })
    expect(greedy).toMatch(/Ask[^<]*\$300/)
  })
})
