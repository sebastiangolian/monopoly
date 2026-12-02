import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { getEdition } from '../editions'
import { createGame } from '../game/rules'
import Board from './Board'
import { getMovementPath } from './Board'
import type { GameEvent } from '../game/events'

describe('board token movement path', () => {
  const movement = (from: number, steps: number, to: number): Extract<GameEvent, { type: 'playerMoved' }> => ({
    id: 2,
    turn: 1,
    actorId: 0,
    type: 'playerMoved',
    from,
    to,
    steps,
    viaCard: false,
    passedGo: false,
    salary: 0,
  })

  it('visits each intervening space in clockwise order', () => {
    expect(getMovementPath(movement(4, 3, 7))).toEqual([5, 6, 7])
  })

  it('wraps around GO one space at a time', () => {
    expect(getMovementPath(movement(38, 4, 2))).toEqual([39, 0, 1, 2])
  })

  it('returns no intermediate animation steps when reduced motion is requested', () => {
    expect(getMovementPath(movement(4, 3, 7), true)).toEqual([])
  })

  it('handles card movement across GO', () => {
    expect(getMovementPath({ ...movement(36, 4, 0), viaCard: true, passedGo: true, salary: 200 })).toEqual([37, 38, 39, 0])
  })

  it('does not create steps for a zero-distance move', () => {
    expect(getMovementPath(movement(12, 0, 12))).toEqual([])
  })

  it('uses the recorded movement distance even when the path crosses the board boundary more than once', () => {
    expect(getMovementPath(movement(38, 42, 0))).toHaveLength(42)
    expect(getMovementPath(movement(38, 42, 0)).at(-1)).toBe(0)
  })
})


describe('localized board accessibility labels', () => {
  it.each([
    ['en', 'Monopoly board with 40 spaces arranged clockwise', 'Game status and controls'],
    ['pl', 'Plansza Monopoly z 40 polami ułożonymi zgodnie z ruchem wskazówek zegara', 'Stan gry i sterowanie'],
    ['es', 'Tablero de Monopoly con 40 casillas en sentido horario', 'Estado y controles de la partida'],
  ] as const)('renders accessible board labels in %s', (language, boardLabel, statusLabel) => {
    const markup = renderToStaticMarkup(
      <Board game={createGame(['Ann', 'Bob'])} language={language} />,
    )

    expect(markup).toContain(`aria-label="${boardLabel}"`)
    expect(markup).toContain(`aria-label="${statusLabel}"`)
  })
})

describe('compact board status', () => {
  it('renders the active player and a dedicated latest-message status area', () => {
    const game = createGame(['Ann', 'Bob'])
    game.dice = [2, 5]
    game.events = [{ id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] }]
    const markup = renderToStaticMarkup(<Board game={game} language="en" />)

    expect(markup).toContain('class="board__mobile-status"')
    expect(markup).toContain('class="board__mobile-player">Ann</strong>')
    expect(markup).toContain('aria-label="Dice: 2 and 5"')
    expect(markup).toContain('Game started with Ann, Bob.')
    expect(markup).toContain('class="board__mobile-message"')
  })
})

describe('board edition', () => {
  it.each(['usa', 'europe', 'poland'] as const)('renders every space name of the %s edition', (editionId) => {
    const game = createGame(['Ann', 'Bob'], { editionId })
    const markup = renderToStaticMarkup(<Board game={game} />)

    for (const { space } of getEdition(editionId).spaces) {
      expect(markup).toContain(`<span class="space__name">${escapeHtml(space.name)}</span>`)
    }
  })

  it.each(['europe', 'poland'] as const)('does not show classic USA street names on the %s board', (editionId) => {
    const markup = renderToStaticMarkup(<Board game={createGame(['Ann', 'Bob'], { editionId })} />)

    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Mediterranean Avenue')
  })
})

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
}
