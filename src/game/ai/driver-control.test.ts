import { describe, expect, it } from 'vitest'
import { advanceComputerUntilHumanTurn, getComputerActorId } from './driver'
import { createGame } from '../rules'
import type { GameState } from '../state'

describe('computer turn controls', () => {
  it('does not advance when the active decision belongs to a human', () => {
    const game = createGame(['Alice', 'Bob'])
    expect(advanceComputerUntilHumanTurn(game)).toBe(game)
  })

  it('resolves a computer turn and stops at the next human decision', () => {
    const initial = createGame(['Computer', 'Human'])
    const game = {
      ...initial,
      players: initial.players.map((player, index) => index === 0
        ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const }
        : player),
    }

    const next = advanceComputerUntilHumanTurn(game, () => 0.5)
    expect(next).not.toBe(game)
    expect(next.phase).not.toBe('gameOver')
    const actorId = getComputerActorId(next)
    expect(next.players.find((player) => player.id === actorId)?.controller).toBe('human')
  })

  it('leaves the state unchanged when the safety limit is zero', () => {
    const initial = createGame(['Computer', 'Human'])
    const game = {
      ...initial,
      players: initial.players.map((player, index) => index === 0
        ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const }
        : player),
    }
    expect(advanceComputerUntilHumanTurn(game, () => 0.5, 0)).toBe(game)
  })

  it('reports every intermediate state so each skipped computer action can be saved', () => {
    const initial = createGame(['Computer', 'Human'])
    const game = {
      ...initial,
      players: initial.players.map((player, index) => index === 0
        ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const }
        : player),
    }
    const saved: GameState[] = []
    const next = advanceComputerUntilHumanTurn(game, () => 0.5, 10_000, (state) => { saved.push(state) })

    expect(saved.length).toBeGreaterThan(0)
    expect(saved[saved.length - 1]).toBe(next)
    expect(saved.every((state, index) => state !== (index === 0 ? game : saved[index - 1]))).toBe(true)
    const actorId = getComputerActorId(next)
    expect(next.players.find((player) => player.id === actorId)?.controller).toBe('human')
  })
})
