import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import PlayerHud from './PlayerHud'

describe('PlayerHud', () => {
  it('shows a card with the cash of every player and marks the current one', () => {
    const game = createGame(['Ann', 'Bob', 'Cid'])
    game.current = 1
    game.players[1].cash = 730
    const cards = renderToStaticMarkup(<PlayerHud game={game} language="en" />).split('<li').slice(1)

    expect(cards).toHaveLength(3)
    expect(cards[0]).toContain('$1,500')
    expect(cards[1]).toContain('Bob')
    expect(cards[1]).toContain('$730')
    expect(cards.map((card) => card.includes('aria-current="true"'))).toEqual([false, true, false])
  })

  it('marks players in Jail and players who went bankrupt', () => {
    const game = createGame(['Ann', 'Bob'])
    game.players[0].inJail = true
    game.players[1].bankrupt = true
    const markup = renderToStaticMarkup(<PlayerHud game={game} language="en" />)

    expect(markup).toContain('aria-label="in Jail"')
    expect(markup).toContain('is-bankrupt')
    expect(markup).not.toContain('$0')
  })
})
