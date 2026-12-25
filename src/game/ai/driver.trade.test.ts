import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { createGame, proposeTrade } from '../rules'
import type { GameState, TradeAssets } from '../state'
import { advanceComputerState, getComputerActorId } from './driver'

const empty: TradeAssets = { cash: 0, properties: [], jailFreeCards: [] }

function mixedState(): GameState {
  const base = createGame(['Human', 'CPU'])
  return {
    ...base,
    players: base.players.map((player) => ({
      ...player,
      controller: player.id === 0 ? 'human' as const : 'computer' as const,
    })),
  }
}

describe('computer trade decision driver', () => {
  it('accepts a clearly beneficial cash offer and settles it exactly once', () => {
    const state = mixedState()
    const pending = proposeTrade(state, 0, 1, { ...empty, cash: 500 }, empty)
    expect(pending.phase).toBe('trade')
    expect(getComputerActorId(pending)).toBe(1)

    const resolved = advanceComputerState(pending)
    expect(resolved.phase).toBe('roll')
    expect(resolved.trade).toBeNull()
    expect(resolved.players.map((player) => player.cash)).toEqual([1000, 2000])
    expect(resolved.events?.some((event) => event.type === 'trade' && event.action === 'accepted' &&
      event.reason === 'favourable')).toBe(true)
    expect(advanceComputerState(resolved)).toBe(resolved)
    expect(resolved.players.map((player) => player.cash)).toEqual([1000, 2000])
  })

  it('keeps an easy computer to what the form promised', () => {
    const state = mixedState()
    const easy = { ...state, players: state.players.map((player) => player.id === 1 ? { ...player, difficulty: 'easy' as const } : player) }
    const pending = proposeTrade(easy, 0, 1, { ...empty, cash: 300 }, empty)
    // The lowest draw is the one that makes an easy computer blunder.
    const next = advanceComputerState(pending, () => 0)
    expect(next.players.map(({ cash }) => cash)).toEqual([1200, 1800])
  })

  it('rejects a low-compensation offer that gives the human a monopoly', () => {
    const state = mixedState()
    const edition = getEdition(state.editionId)
    const group = edition.colourGroups.brown.map((id) =>
      edition.spaces.findIndex((entry) => entry.id === id),
    )
    const requestedProperty = group[0]
    const owners = Object.fromEntries(group.map((index) => [index, index === requestedProperty ? 1 : 0]))
    const withSet = { ...state, owners }
    const pending = proposeTrade(
      withSet, 0, 1,
      { ...empty, cash: 20 },
      { ...empty, properties: [requestedProperty] },
    )
    expect(pending.phase).toBe('trade')

    const resolved = advanceComputerState(pending)
    expect(resolved.phase).toBe('roll')
    expect(resolved.trade).toBeNull()
    expect(resolved.owners).toEqual(owners)
    expect(resolved.players.map((player) => player.cash)).toEqual(state.players.map((player) => player.cash))
    expect(resolved.events?.some((event) => event.type === 'trade' && event.action === 'rejected' &&
      event.reason === 'monopolyRisk')).toBe(true)
  })

  it('rejects an economically unfavourable offer without transferring assets', () => {
    const state = mixedState()
    const pending = proposeTrade(
      state, 0, 1,
      empty,
      { ...empty, cash: 300 },
    )
    const resolved = advanceComputerState(pending)
    expect(resolved.trade).toBeNull()
    expect(resolved.players.map((player) => player.cash)).toEqual(state.players.map((player) => player.cash))
    expect(resolved.events?.some((event) => event.type === 'trade' && event.action === 'rejected' &&
      event.reason === 'unfavourable')).toBe(true)
  })

  it('does not make a decision for a human recipient', () => {
    const state = createGame(['Alice', 'Bob'])
    const pending = proposeTrade(state, 0, 1, { ...empty, cash: 100 }, empty)
    expect(getComputerActorId(pending)).toBe(1)
    expect(advanceComputerState(pending)).toBe(pending)
  })

  it('preserves the pending offer when a computer decision cannot be legally settled', () => {
    const state = mixedState()
    const pending = proposeTrade(state, 0, 1, { ...empty, cash: 100 }, empty)
    const invalidated = {
      ...pending,
      players: pending.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    expect(advanceComputerState(invalidated)).toBe(invalidated)
  })
})
