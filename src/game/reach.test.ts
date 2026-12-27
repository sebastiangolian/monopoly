import { describe, expect, it } from 'vitest'
import { getNextRollRisk, getVisitors } from './reach'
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

describe('what the next roll can cost', () => {
  // The other player owns the light blue streets 6, 8 and 9 with a hotel on 9.
  const owners = { 6: 1, 8: 1, 9: 1 }
  const rich = { ...table([0, 20]), owners, buildings: { 6: 4, 8: 4, 9: 'hotel' } as const }

  it('adds up the throws that cost more than the cash', () => {
    // 6 and 8 cost 400 each (5 + 5 throws), 9 costs 600 (4 throws), the income tax 200 (3 throws).
    expect(getNextRollRisk(rich, 0, 600)).toBeNull()
    expect(getNextRollRisk(rich, 0, 599)).toEqual({ percent: 11, highest: 600 })
    expect(getNextRollRisk(rich, 0, 399)).toEqual({ percent: 39, highest: 600 })
    expect(getNextRollRisk(rich, 0, 199)).toEqual({ percent: 47, highest: 600 })
  })

  it('counts the salary on the way, not the own streets, and depends on the dice for a utility', () => {
    const beforeGo = { ...rich, players: rich.players.map((player, seat) => seat === 0 ? { ...player, position: 39 } : player) }
    expect(getNextRollRisk(beforeGo, 0, 400)).toBeNull()
    expect(getNextRollRisk(beforeGo, 0, 399)).toEqual({ percent: 8, highest: 600 })
    expect(getNextRollRisk({ ...rich, owners: { 6: 0, 8: 0, 9: 0 } }, 0, 200)).toBeNull()
    expect(getNextRollRisk({ ...table([5, 0]), owners: { 12: 1 } }, 0, 27)).toEqual({ percent: 17, highest: 28 })
  })

  it('says nothing about a player in Jail, mortgaged streets and an owner in Jail under the house rule', () => {
    const jail = (seat: number) => rich.players.map((player, index) => index === seat ? { ...player, inJail: true } : player)
    expect(getNextRollRisk({ ...rich, players: jail(0) }, 0, 0)).toBeNull()
    expect(getNextRollRisk({ ...rich, buildings: {}, mortgaged: [6, 8, 9] }, 0, 200)).toBeNull()
    expect(getNextRollRisk({ ...rich, players: jail(1), houseRules: ['noRentInJail'] }, 0, 200)).toBeNull()
  })
})
