import { describe, expect, it } from 'vitest'
import { createGame } from './rules'
import { calculateNetWorth, calculatePropertyValue, getFinalStandings } from './standings'
import type { GameState } from './state'

describe('final standings and net worth', () => {
  it('ranks the winner first and bankrupt players in reverse elimination order', () => {
    const game = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...game,
      phase: 'gameOver',
      winnerId: 0,
      eliminationOrder: [1, 3, 2],
      players: game.players.map((player) => [1, 2, 3].includes(player.id)
        ? { ...player, bankrupt: true, cash: 0, position: -1 }
        : player),
    }

    const standings = getFinalStandings(state)

    expect(standings.map(({ player, rank }) => [rank, player.name])).toEqual([
      [1, 'Ann'],
      [2, 'Cara'],
      [3, 'Dan'],
      [4, 'Bob'],
    ])
    expect(state.players.map((player) => player.name)).toEqual(['Ann', 'Bob', 'Cara', 'Dan'])
    expect(state.players.slice(1).every((player) => player.bankrupt)).toBe(true)
  })

  it('calculates net worth from cash and the purchase value of owned properties', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      winnerId: 0,
      phase: 'gameOver',
      owners: { 1: 0, 3: 0, 5: 0, 12: 1, 4: 0 },
      players: game.players.map((player) => player.id === 0
        ? { ...player, cash: 725 }
        : { ...player, cash: 300 }),
    }

    expect(calculatePropertyValue(0, state.owners)).toBe(320)
    expect(calculateNetWorth(state.players[0], state.owners)).toBe(1045)
    expect(calculateNetWorth(state.players[1], state.owners)).toBe(450)
    expect(getFinalStandings(state).map(({ netWorth }) => netWorth)).toEqual([1045, 450])
    expect(getFinalStandings(state)[0]).toMatchObject({
      cash: 725,
      propertyValue: 320,
      netWorth: 1045,
    })
  })

  it('keeps unrecorded bankrupt players in the standings as a defensive fallback', () => {
    const game = createGame(['Ann', 'Bob', 'Cara'])
    const state: GameState = {
      ...game,
      phase: 'gameOver',
      winnerId: 0,
      eliminationOrder: [1],
      players: game.players.map((player) => player.id === 1 || player.id === 2
        ? { ...player, bankrupt: true }
        : player),
    }

    expect(getFinalStandings(state).map(({ player }) => player.id)).toEqual([0, 1, 2])
  })
})
