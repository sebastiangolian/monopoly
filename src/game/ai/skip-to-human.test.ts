import { describe, expect, it } from 'vitest'
import { validateGameState } from '../persistence'
import { createGame, declareBankruptcy, dropOutOfAuction, pass } from '../rules'
import type { GameState } from '../state'
import { finishComputerOnlyAuction, hasPeopleLeft, isComputerOnlyAuction, skipComputerActionsUntilHuman } from './skip-to-human'

/** Ann (a person) passes on Boardwalk, so she and two computers bid for it. */
function auction(): GameState {
  const base = createGame(['Ann', 'Bot', 'Cid'])
  return pass({
    ...base,
    phase: 'decision',
    players: base.players.map((player) => player.id === 0
      ? { ...player, position: 39 }
      : { ...player, controller: 'computer' as const, difficulty: 'normal' as const }),
  })
}

describe('computer-only auctions', () => {
  it('waits while a person can still bid', () => {
    const state = auction()
    expect(state.phase).toBe('auction')
    expect(isComputerOnlyAuction(state)).toBe(false)
    expect(finishComputerOnlyAuction(state)).toBe(state)
  })

  it('sells the property to a computer at once after the person drops out', () => {
    const state = dropOutOfAuction(auction(), 0)
    expect(isComputerOnlyAuction(state)).toBe(true)

    const settled = finishComputerOnlyAuction(state)
    expect(settled.phase).not.toBe('auction')
    const owner = settled.players.find((player) => player.id === settled.owners[39])
    expect(owner?.controller).toBe('computer')
    expect(owner!.cash).toBeLessThan(1500)
    // The next step belongs to the normal turn: nothing after the auction is skipped.
    expect(settled.current).toBe(state.current)
  })

  it('leaves other phases alone', () => {
    const state = createGame(['Ann', 'Bot'])
    expect(isComputerOnlyAuction(state)).toBe(false)
    expect(finishComputerOnlyAuction(state)).toBe(state)
  })
})

describe('a game that the last person has left', () => {
  /** Ann, the only person, cannot pay on her first turn; two or three computers go on. */
  const out = (names: string[], difficulty: 'easy' | 'normal' | 'hard') => {
    const base = createGame(names)
    return declareBankruptcy({
      ...base, current: 0, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: 5000 },
      players: base.players.map((player) => player.id === 0 ? player : { ...player, controller: 'computer', difficulty }),
    })
  }

  it.each([['easy', 1], ['normal', 2], ['hard', 3]] as const)('is played to its end by %s computers', (difficulty, seed) => {
    let state = seed * 7919
    const random = () => { state = (state * 48271) % 2147483647; return state / 2147483647 }
    const game = out(['Ann', 'Bot', 'Cid', 'Dot'], difficulty)
    expect(hasPeopleLeft(game)).toBe(false)
    const over = skipComputerActionsUntilHuman(game, random)
    expect(over.phase).toBe('gameOver')
    expect(over.winnerId).toBeGreaterThan(0)
    expect(validateGameState(over)).toBe(true)
  })

  it('goes on to the turn of a person while there is one', () => {
    const base = createGame(['Ann', 'Bot', 'Cid'])
    const game: GameState = { ...base, current: 1, phase: 'roll', players: base.players.map((player) => player.id === 0 ? player : { ...player, controller: 'computer', difficulty: 'normal' }) }
    expect(hasPeopleLeft(game)).toBe(true)
    expect(skipComputerActionsUntilHuman(game, () => 0.4).phase).not.toBe('gameOver')
  })
})
