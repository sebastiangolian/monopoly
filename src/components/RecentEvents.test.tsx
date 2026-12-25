import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../game/events'
import { buildOnGroup, createGame, payDebt, rollAndMove } from '../game/rules'
import RecentEvents from './RecentEvents'

type Draft = GameEvent extends infer Event ? Event extends GameEvent ? Omit<Event, 'id' | 'turn'> : never : never
const base = createGame(['Ann', 'Bob'])
const render = (drafts: Draft[], language: 'en' | 'pl' = 'en') => renderToStaticMarkup(
  <RecentEvents language={language} game={{ ...base, events: [...base.events!, ...drafts.map((draft, index) => ({ ...draft, id: index + 2, turn: 1 }) as GameEvent)] }} />)
const assets = (cash: number) => ({ cash, properties: [], jailFreeCards: [] })
const trade = (action: 'proposed' | 'accepted'): Draft => ({ actorId: 0, type: 'trade', action, proposerId: 0, recipientId: 1, offer: assets(77), request: assets(5) })
const bought = (propertyIndex: number): Draft => ({ actorId: 1, type: 'propertyPurchased', propertyIndex, price: 60 })

describe('RecentEvents', () => {
  it('is not there before anything has happened', () => {
    expect(render([])).toBe('')
    expect(render([{ actorId: 0, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' }])).toBe('')
  })

  it('keeps an offer private until it is accepted', () => {
    expect(render([trade('proposed')])).toBe('')
    expect(render([trade('proposed'), trade('accepted')])).toContain('$77')
  })

  it('shows the newest events first, in the language of the player', () => {
    const markup = render([bought(1), bought(3)], 'pl')
    expect(markup).toContain('Ostatnie zdarzenia')
    expect(markup.indexOf('Baltic Avenue')).toBeLessThan(markup.indexOf('Mediterranean Avenue'))
  })

  it('tells about houses built with one tap once, with the whole price', () => {
    const built = buildOnGroup({ ...base, owners: { 6: 0, 8: 0, 9: 0 } }, 6)
    expect(built.players[0].cash).toBe(1350)
    const markup = renderToStaticMarkup(<RecentEvents game={built} language="en" />)
    expect(markup.match(/<li>/g)).toHaveLength(1)
    expect(markup).toContain('$150')
  })

  it.each([['en', 'Ann paid $120 in income tax; $80 is still owed.', 'Ann settled a debt of $80 to the bank.'], ['pl', 'brakuje jeszcze $80', 'Ann spłaca bankowi dług $80.']] as const)('says in words (%s) what is still owed, and when it is paid', (language, short, settled) => {
    const start = { ...base, players: base.players.map((player) => player.id === 0 ? { ...player, cash: 120 } : player) }
    const owing = rollAndMove(start, [1, 3])
    const text = (game: typeof owing) => renderToStaticMarkup(<RecentEvents game={game} language={language} />)
    expect(text(owing)).toContain(short)
    const paid = payDebt({ ...owing, players: owing.players.map((player) => player.id === 0 ? { ...player, cash: 90 } : player) })
    expect(text(paid)).toContain(settled)
  })
})
