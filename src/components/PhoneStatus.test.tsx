import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import PhoneStatus from './PhoneStatus'

const render = (game: GameState) => renderToStaticMarkup(<PhoneStatus game={game} language="en" spaceName="Baltic Avenue" />)

describe('PhoneStatus', () => {
  it('shows the current player, their space, the dice and the cash of every player', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    game.players[1].cash = 730
    const markup = render(game)

    expect(markup).toContain('<strong>Ann</strong>')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('$1,500')
    expect(markup).toContain('$730')
  })

  it('names doubles and shows blank dice before the first roll', () => {
    expect(render({ ...createGame(['Ann', 'Bob']), dice: [4, 4] as const })).toContain('aria-label="Dice rolled: 4 and 4, total 8, doubles"')
    expect(render(createGame(['Ann', 'Bob']))).toContain('data-rolled="false"')
  })

  it('shows the latest event, but not a trade offer that its recipient has not opened yet', () => {
    const game = createGame(['Ann', 'Bob'])
    game.events = [{ id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] }]
    expect(render(game)).toContain('Game started with Ann, Bob.')

    game.phase = 'trade'
    game.events = [...game.events, {
      id: 2, turn: 1, actorId: 0, type: 'trade', action: 'proposed', proposerId: 0, recipientId: 1,
      offer: { cash: 100, properties: [], jailFreeCards: [] }, request: { cash: 0, properties: [], jailFreeCards: [] },
    }]
    expect(render(game)).toContain('Game started with Ann, Bob.')
  })
})
