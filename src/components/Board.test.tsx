import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const responsiveStyles = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
import { renderToStaticMarkup } from 'react-dom/server'
import { getEdition } from '../editions'
import { createGame } from '../game/rules'
import Board from './Board'
import { clampZoom, getMovementPath, getZoomKeyboardAction, getZoomOffset, getZoomScaleFromGesture } from './Board'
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

  it('animates card movement backwards one space at a time', () => {
    expect(getMovementPath({ ...movement(7, -3, 4), viaCard: true })).toEqual([6, 5, 4])
  })

  it('animates a card teleport to Jail along the board path without passing GO', () => {
    expect(getMovementPath({ ...movement(7, 3, 10), viaCard: true, passedGo: false, salary: 0 })).toEqual([8, 9, 10])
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
    // Stage 56: on phones the dice are shown once, in the action bar, not in the board status.
    expect(markup).not.toContain('Dice: 2 and 5')
    expect(markup).toContain('Game started with Ann, Bob.')
    expect(markup).toContain('class="board__mobile-message"')
  })
})

describe('board edition', () => {
  it.each(['usa', 'europe', 'poland'] as const)('renders every space name of the %s edition', (editionId) => {
    const game = createGame(['Ann', 'Bob'], { editionId })
    const markup = renderToStaticMarkup(<Board game={game} />)

    for (const { space } of getEdition(editionId).spaces) {
      expect(markup).toContain(`<span class="space__name-full">${escapeHtml(space.name)}</span>`)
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

describe('board zoom calculations', () => {
  it.each([
    [0.2, 1],
    [1, 1],
    [1.25, 1.25],
    [3, 3],
    [4, 3],
  ])('clamps zoom scale %s to %s', (scale, expected) => {
    expect(clampZoom(scale)).toBe(expected)
  })

  it('scales from the initial pinch distance and clamps the result', () => {
    expect(getZoomScaleFromGesture(1, 100, 150)).toBe(1.5)
    expect(getZoomScaleFromGesture(2, 100, 200)).toBe(3)
    expect(getZoomScaleFromGesture(2, 100, 10)).toBe(1)
    expect(getZoomScaleFromGesture(2, 0, 100)).toBe(3)
  })

  it('keeps the pinch origin anchored while the board scales', () => {
    expect(getZoomOffset(0, 50, 50, 2, 1)).toBe(-50)
    expect(getZoomOffset(10, 50, 70, 2, 1)).toBe(-10)
  })
})

describe('board zoom controls and accessible rendering', () => {
  it('renders labelled zoom controls, fit action and a live zoom percentage', () => {
    const markup = renderToStaticMarkup(<Board game={createGame(['Ann', 'Bob'])} language="en" />)
    expect(markup).toContain('aria-label="Use plus and minus to zoom')
    expect(markup).toContain('aria-label="Zoom in"')
    expect(markup).toContain('aria-label="Zoom out"')
    expect(markup).toContain('Fit board')
    expect(markup).toContain('aria-live="polite"')
    expect(markup).toContain('100%')
    expect(markup).toContain('tabindex="0"')
  })

  it('localizes zoom controls in Polish', () => {
    const markup = renderToStaticMarkup(<Board game={createGame(['Ann', 'Bob'])} language="pl" />)
    expect(markup).toContain('Powiększ planszę')
    expect(markup).toContain('Pomniejsz planszę')
    expect(markup).toContain('Dopasuj planszę')
  })
})

describe('board prices and player rendering', () => {
  it('renders player tokens and marks the active player position', () => {
    const game = createGame(['Ann', 'Bob'])
    game.players[0].position = 3
    game.players[1].position = 3
    const markup = renderToStaticMarkup(<Board game={game} />)
    expect(markup).toContain('space--active-player')
    expect(markup).toContain('space__tokens')
    expect(markup).toMatch(/class="token token--shape-\d+ is-active"/)
    expect(markup).toContain('Ann')
    expect(markup).toContain('Bob')
  })

  it.each(['usa', 'europe', 'poland'] as const)('renders edition prices on the %s board', (editionId) => {
    const markup = renderToStaticMarkup(<Board game={createGame(['Ann', 'Bob'], { editionId })} />)
    expect(markup).toContain('space__note')
    expect(markup).toContain('space__name-full')
  })
})

describe('board keyboard zoom controls', () => {
  it.each([
    ['+', 'in'], ['=', 'in'], ['-', 'out'], ['_', 'out'], ['0', 'fit'],
  ] as const)('maps %s to %s', (key, action) => {
    expect(getZoomKeyboardAction(key)).toBe(action)
  })

  it('ignores unrelated keys, modifier shortcuts and focused buttons', () => {
    expect(getZoomKeyboardAction('a')).toBeNull()
    expect(getZoomKeyboardAction('+', { ctrlKey: true })).toBeNull()
    expect(getZoomKeyboardAction('0', { metaKey: true })).toBeNull()
    expect(getZoomKeyboardAction('-', {}, true)).toBeNull()
  })
})

describe('computer token presentation', () => {
  it.each([
    ['en', 'Computer'],
    ['pl', 'Komputer'],
    ['es', 'Ordenador'],
  ] as const)('labels computer tokens accessibly and visibly in %s', (language, label) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderToStaticMarkup(<Board game={game} language={language} />)
    expect(markup).toContain(label)
    expect(markup).toContain('Bot')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('🤖')
    expect(markup).toContain('class="space__token-controller"')
    expect(markup).toContain(label)
  })

  it.each(['usa', 'europe', 'poland'] as const)('keeps the computer token indicator on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderToStaticMarkup(<Board game={game} language={language} />)
      expect(markup).toContain(`Bot 🤖`)
      expect(markup).toContain(label)
    }
  })
})


describe('Stage 41 responsive and accessibility contracts', () => {
  it('defines dedicated desktop, tablet and phone layout breakpoints', () => {
    expect(responsiveStyles).toContain('@media (min-width: 600px) and (max-width: 1099px)')
    expect(responsiveStyles).toContain('@media (min-width: 1100px) and (orientation: landscape)')
    expect(responsiveStyles).toContain('@media (max-width: 599px) and (orientation: portrait)')
    expect(responsiveStyles).toContain('@media (orientation: landscape) and (min-width: 480px) and (max-width: 1024px)')
  })

  it('keeps interactive targets at least 44px and gives keyboard focus a visible outline', () => {
    expect(responsiveStyles).toContain('min-height: 2.75rem')
    expect(responsiveStyles).toContain(':where(button, input, select, textarea, a, [tabindex]):focus-visible')
    expect(responsiveStyles).toContain('outline: 3px solid #1d4ed8')
  })

  it('supports reduced motion across transitions, animations and scrolling', () => {
    expect(responsiveStyles).toContain('@media (prefers-reduced-motion: reduce)')
    expect(responsiveStyles).toContain('animation-duration: 0.01ms !important')
    expect(responsiveStyles).toContain('transition-duration: 0.01ms !important')
    expect(responsiveStyles).toContain('scroll-behavior: auto !important')
  })

  it('prevents horizontal overflow and keeps panel content shrinkable', () => {
    expect(responsiveStyles).toContain('max-width: 100%')
    expect(responsiveStyles).toContain('overflow-wrap: anywhere')
    expect(responsiveStyles).toContain('overscroll-behavior: contain')
    expect(responsiveStyles).toContain('touch-action: none')
  })
})
