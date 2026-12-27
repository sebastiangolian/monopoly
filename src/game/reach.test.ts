import { describe, expect, it } from 'vitest'
import { getVisitors } from './reach'
import { createGame } from './rules'

const table = (positions: number[]) => {
  const game = createGame(positions.map((_, seat) => `Player ${seat + 1}`))
  return { ...game, players: game.players.map((player, seat) => ({ ...player, position: positions[seat] })) }
}

describe('who can come to a space with the next roll', () => {
  it('counts the 36 throws of two dice', () => {
    const chances = Array.from({ length: 15 }, (_, steps) => getVisitors(table([0, 20]), steps)[0]?.percent)
    expect(chances).toEqual([undefined, undefined, 3, 6, 8, 11, 14, 17, 14, 11, 8, 6, 3, undefined, undefined])
  })

  it('goes on past GO', () => {
    expect(getVisitors(table([35, 10]), 2)).toEqual([{ playerId: 0, percent: 17 }])
  })

  it('leaves out the owner, a bankrupt player and one in Jail', () => {
    const game = { ...table([0, 0, 0, 0]), owners: { 6: 0 } }
    game.players[1] = { ...game.players[1], bankrupt: true }
    game.players[2] = { ...game.players[2], inJail: true }
    expect(getVisitors(game, 6)).toEqual([{ playerId: 3, percent: 14 }])
  })
})
