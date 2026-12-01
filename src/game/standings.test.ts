import { describe, expect, it } from 'vitest'
import { SPACES } from '../board/spaces'
import { calculateFinalStandings, createGame, declareBankruptcy } from './rules'
import type { GameState } from './state'

const index = (name: string) => SPACES.findIndex((space) => space.name === name)

describe('final standings', () => {
  it('places the winner first and bankrupt players in reverse elimination order', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 0,
      bankruptcyOrder: [2, 1, 3],
      players: base.players.map((player) => [1, 2, 3].includes(player.id)
        ? { ...player, bankrupt: true, cash: 0 }
        : player),
    }

    expect(calculateFinalStandings(state).map(({ playerId }) => playerId)).toEqual([0, 3, 1, 2])
  })

  it('adds remaining cash and the printed value of owned properties', () => {
    const base = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 0,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { [index('Mediterranean Avenue')]: 0, [index('Baltic Avenue')]: 0 },
    }

    expect(calculateFinalStandings(state)[0]).toEqual({
      playerId: 0,
      playerName: 'Ann',
      bankrupt: false,
      cash: 1234,
      propertyValue: 120,
      netWorth: 1354,
    })
  })

  it('records each actual bankruptcy in elimination order for later reversal', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const first = declareBankruptcy({
      ...base,
      phase: 'debt',
      debt: { debtorId: 2, creditorId: null, amount: 10 },
      players: base.players.map((player) => player.id === 2 ? { ...player, cash: 0 } : player),
    })
    const second = declareBankruptcy({
      ...first,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 10 },
    })

    expect(second.bankruptcyOrder).toEqual([2, 1])
    expect(calculateFinalStandings(second).map(({ playerId }) => playerId)).toEqual([0, 1, 2])
  })

  it('uses a deterministic fallback for bankrupt players missing from legacy elimination history', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 0,
      players: base.players.map((player) => player.id === 0
        ? player
        : { ...player, bankrupt: true, cash: 0 }),
    }

    expect(calculateFinalStandings(state).map(({ playerId }) => playerId)).toEqual([0, 2, 1])
  })
})
