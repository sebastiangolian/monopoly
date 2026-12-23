import { describe, expect, it } from 'vitest'
import { createGame, dropOutOfAuction, pass } from '../rules'
import type { GameState } from '../state'
import { finishComputerOnlyAuction, isComputerOnlyAuction } from './skip-to-human'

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
