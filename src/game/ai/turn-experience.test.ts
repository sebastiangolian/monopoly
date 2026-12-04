import { describe, expect, it, vi } from 'vitest'
import { createGame, endTurn, pass } from '../rules'
import { saveGame, readGameSave } from '../persistence'
import type { GameState } from '../state'
import {
  advanceComputerTurn,
  COMPUTER_TURN_DELAYS,
  getComputerTurnActor,
  skipComputerTurnsToHuman,
} from './turn-experience'

const computer = (state: GameState, ids: number[] = [state.players[state.current].id]): GameState => ({
  ...state,
  players: state.players.map((player) => ids.includes(player.id)
    ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const }
    : player),
})

function memoryStorage() {
  let value: string | null = null
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next },
    value: () => value,
  }
}

describe('computer turn experience', () => {
  it.each([
    ['slow', 1000],
    ['normal', 350],
    ['fast', 100],
    ['instant', 0],
  ] as const)('uses the configured %s playback delay', (speed, delay) => {
    expect(COMPUTER_TURN_DELAYS[speed]).toBe(delay)
  })

  it('identifies only the computer responsible for the current phase', () => {
    const base = createGame(['Human', 'CPU'])
    const cpuTurn = computer({ ...base, current: 1 })
    expect(getComputerTurnActor(cpuTurn)?.id).toBe(1)
    expect(getComputerTurnActor(base)).toBeNull()
    expect(getComputerTurnActor({ ...cpuTurn, phase: 'gameOver' })).toBeNull()
  })

  it('delegates one ordinary action to the domain driver', () => {
    const base = computer(createGame(['CPU', 'Human']))
    const state = { ...base, phase: 'endTurn' as const }
    const next = advanceComputerTurn(state, () => 0)
    expect(next).not.toBe(state)
    expect(next.current).toBe(1)
    expect(next.phase).toBe('roll')
  })

  it('does not execute an action for a human-controlled actor', () => {
    const state = createGame(['Human', 'Other'])
    expect(advanceComputerTurn(state)).toBe(state)
  })

  it('fast-forwards to the next human and calls autosave after each resolved action', () => {
    const base = computer(createGame(['CPU', 'Human']))
    const state = { ...base, phase: 'endTurn' as const }
    const storage = memoryStorage()
    const savedSnapshots: GameState[] = []
    const result = skipComputerTurnsToHuman(state, () => 0, 20, (snapshot) => {
      savedSnapshots.push(snapshot)
      expect(saveGame(snapshot, storage)).toBe(true)
    })

    expect(result).toMatchObject({ actions: 1, reachedHumanTurn: true })
    expect(result.state.current).toBe(1)
    expect(getComputerTurnActor(result.state)).toBeNull()
    expect(savedSnapshots).toEqual([result.state])
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game: result.state })
  })

  it('stops safely when the action limit is reached', () => {
    const state = computer({ ...createGame(['CPU', 'Human']), phase: 'endTurn' })
    const result = skipComputerTurnsToHuman(state, () => 0, 0)
    expect(result.actions).toBe(0)
    expect(result.state).toBe(state)
    expect(result.reachedHumanTurn).toBe(false)
  })

  it('resumes a saved computer phase without replaying the previous transition', () => {
    const base = computer(createGame(['CPU', 'Human']))
    const saved = { ...base, phase: 'endTurn' as const }
    const storage = memoryStorage()
    expect(saveGame(saved, storage)).toBe(true)

    const loaded = readGameSave(storage)
    expect(loaded.status).toBe('loaded')
    if (loaded.status !== 'loaded') throw new Error('Expected the saved game to load.')

    expect(getComputerTurnActor(loaded.game)?.id).toBe(saved.players[saved.current].id)
    const resumed = advanceComputerTurn(loaded.game, () => 0)
    expect(resumed.current).toBe(1)
    expect(resumed.phase).toBe('roll')
  })

  it('handles a computer-owned debt phase using the existing debt rules', () => {
    const base = computer(createGame(['CPU', 'Human']))
    const state: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 25 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    expect(getComputerTurnActor(state)?.id).toBe(0)
    const next = advanceComputerTurn(state)
    expect(next.players.find((player) => player.id === 0)?.bankrupt).toBe(true)
  })

  it('handles a computer-owned auction response', () => {
    const base = computer(createGame(['CPU', 'Human']))
    const auction = pass({ ...base, phase: 'decision' })
    if (auction.phase !== 'auction' || auction.auction?.currentBidderId == null) {
      throw new Error('Expected pass to open an auction.')
    }
    const bidderId = auction.auction.currentBidderId
    const state: GameState = {
      ...auction,
      players: auction.players.map((player) => player.id === bidderId
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    expect(getComputerTurnActor(state)?.id).toBe(bidderId)
    expect(advanceComputerTurn(state)).not.toBe(state)
  })

  it('handles a computer recipient in a pending trade', () => {
    const base = createGame(['Human', 'CPU'])
    const state: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 1200, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const }
        : player),
    }
    expect(getComputerTurnActor(state)?.id).toBe(1)
    expect(advanceComputerTurn(state)).not.toBe(state)
  })
})
