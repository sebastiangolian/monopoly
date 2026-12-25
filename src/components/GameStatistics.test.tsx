import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import GameStatistics from './GameStatistics'

describe('GameStatistics', () => {
  it('sums up a log that reaches back to the start of the game', () => {
    expect(renderToStaticMarkup(<GameStatistics game={createGame(['Ann', 'Bob'])} />)).toContain('panel__statistics')
  })

  it.each([
    ['is empty', []],
    ['started again in the middle of the game', [{ id: 1, turn: 1, actorId: 0, type: 'turnEnded', nextPlayerId: 1 }]],
  ])('shows no numbers when the log %s', (_, events) => {
    const game = { ...createGame(['Ann', 'Bob']), events } as unknown as GameState
    expect(renderToStaticMarkup(<GameStatistics game={game} />)).toBe('')
  })
})
