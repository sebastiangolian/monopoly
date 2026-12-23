import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame } from './rules'
import { createAppGame, randomSeed } from './e2eControls'

describe('new game state', () => {
  it('creates a clean game without carrying over previous gameplay data', () => {
    const previous = createGame(['Alice', 'Bob', 'Cara'])
    const finished = {
      ...previous,
      phase: 'gameOver' as const,
      winnerId: 0,
      bankruptcyOrder: [2, 1],
      owners: { 3: 0, 5: 1 },
      buildings: { 1: 2, 39: 'hotel' },
      players: previous.players.map((player) => player.id === 1
        ? { ...player, bankrupt: true, cash: 0, position: -1 }
        : player),
    }

    expect(finished.phase).toBe('gameOver')
    expect(finished.owners).toEqual({ 3: 0, 5: 1 })
    expect(finished.buildings).toEqual({ 1: 2, 39: 'hotel' })
    expect(finished.bankruptcyOrder).toEqual([2, 1])
    const next = createGame(['Alice', 'Bob', 'Cara'])

    expect(next.players.map(({ id, name, controller, difficulty, cash, position, bankrupt, inJail, jailAttempts, jailFreeCards }) => ({
      id, name, controller, difficulty, cash, position, bankrupt, inJail, jailAttempts, jailFreeCards,
    }))).toEqual([
      { id: 0, name: 'Alice', controller: 'human', difficulty: null, cash: 1500, position: 0, bankrupt: false, inJail: false, jailAttempts: 0, jailFreeCards: [] },
      { id: 1, name: 'Bob', controller: 'human', difficulty: null, cash: 1500, position: 0, bankrupt: false, inJail: false, jailAttempts: 0, jailFreeCards: [] },
      { id: 2, name: 'Cara', controller: 'human', difficulty: null, cash: 1500, position: 0, bankrupt: false, inJail: false, jailAttempts: 0, jailFreeCards: [] },
    ])
    expect(next.phase).toBe('roll')
    expect(next.winnerId).toBeNull()
    expect(next.bankruptcyOrder).toEqual([])
    expect(next.owners).toEqual({})
    expect(next.buildings).toEqual({})
    expect(next.debt).toBeNull()
    expect(next.pendingPayments).toEqual([])
    expect(next.debtResumePhase).toBeNull()
    expect(next.debtContinuation).toBeNull()
    expect(next.dice).toBeNull()
    expect(next.doublesCount).toBe(0)
    expect(next.bankruptcySummary).toBeNull()
  })
})

describe('new game player controllers', () => {
  it.each(['usa', 'europe', 'poland'] as const)('creates a mixed human/computer game on the %s edition', (editionId) => {
    const game = createAppGame(
      ['Human', 'Computer A', 'Human 2', 'Computer B'],
      editionId,
      ['human', 'computer', 'human', 'computer'],
    )
    expect(game.editionId).toBe(editionId)
    expect(game.players.map(({ name, controller, difficulty }) => ({ name, controller, difficulty }))).toEqual([
      { name: 'Human', controller: 'human', difficulty: null },
      { name: 'Computer A', controller: 'computer', difficulty: 'normal' },
      { name: 'Human 2', controller: 'human', difficulty: null },
      { name: 'Computer B', controller: 'computer', difficulty: 'normal' },
    ])
  })

  it('applies each selected seat controller while preserving the default difficulty', () => {
    const game = createAppGame(
      ['Human', 'Computer 1', 'Computer 2'],
      'usa',
      ['human', 'computer', 'computer'],
    )
    expect(game.players.map(({ controller, difficulty }) => ({ controller, difficulty }))).toEqual([
      { controller: 'human', difficulty: null },
      { controller: 'computer', difficulty: 'normal' },
      { controller: 'computer', difficulty: 'normal' },
    ])
  })
})

describe('deck order of a new app game', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('shuffles both decks differently from game to game', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.1).mockReturnValueOnce(0.7)
    const first = createAppGame(['Ann', 'Bob'])
    const second = createAppGame(['Ann', 'Bob'])

    expect(second.decks.chance.draw).not.toEqual(first.decks.chance.draw)
    expect(second.decks.communityChest.draw).not.toEqual(first.decks.communityChest.draw)
    expect([...second.decks.chance.draw].sort((a, b) => a - b)).toEqual([...first.decks.chance.draw].sort((a, b) => a - b))
  })

  it('creates seeds that a save accepts across the whole random range', () => {
    expect(randomSeed(() => 0)).toBe(0)
    expect(randomSeed(() => 1 - Number.EPSILON)).toBe(0xffffffff)
  })
})
