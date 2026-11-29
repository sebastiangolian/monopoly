import { describe, expect, it } from 'vitest'
import { SPACES } from '../board/spaces'
import { JAIL_POSITION, buy, calculateRent, canBuy, createGame, endTurn, pass, rollAndMove } from './rules'
import type { GameState } from './state'

const idx = (name: string) => SPACES.findIndex((s) => s.name === name)

function setup(owners: Record<number, number> = {}, patch: Partial<GameState> = {}, firstPlayerPosition = 0) {
  const game = createGame(['Ann', 'Bob'])
  return {
    ...game,
    players: game.players.map((player) => player.id === 0 ? { ...player, position: firstPlayerPosition } : player),
    owners,
    ...patch,
  }
}

describe('rent calculation', () => {
  it('charges base rent for a lone colour-group property', () => {
    expect(calculateRent(idx('Baltic Avenue'), { [idx('Baltic Avenue')]: 0 }, 7)).toBe(4)
  })
  it('doubles rent when the owner holds the whole colour group', () => {
    const owners = { [idx('Baltic Avenue')]: 0, [idx('Mediterranean Avenue')]: 0 }
    expect(calculateRent(idx('Baltic Avenue'), owners, 7)).toBe(8)
  })
  it('does not double when the group is split between owners', () => {
    const owners = { [idx('Baltic Avenue')]: 0, [idx('Mediterranean Avenue')]: 1 }
    expect(calculateRent(idx('Baltic Avenue'), owners, 7)).toBe(4)
  })
  it('scales railroad rent with railroads owned', () => {
    const rr = SPACES.map((s, i) => (s.type === 'railroad' ? i : -1)).filter((i) => i >= 0)
    expect(calculateRent(rr[0], { [rr[0]]: 0 }, 5)).toBe(25)
    expect(calculateRent(rr[0], { [rr[0]]: 0, [rr[1]]: 0 }, 5)).toBe(50)
    expect(calculateRent(rr[0], { [rr[0]]: 0, [rr[1]]: 0, [rr[2]]: 0 }, 5)).toBe(100)
    expect(calculateRent(rr[0], Object.fromEntries(rr.map((i) => [i, 0])), 5)).toBe(200)
    expect(calculateRent(rr[0], { [rr[0]]: 0, [rr[1]]: 1 }, 5)).toBe(25)
  })
  it('scales utility rent with dice and utilities owned', () => {
    const e = idx('Electric Company')
    const w = idx('Water Works')
    expect(calculateRent(e, { [e]: 0 }, 9)).toBe(36)
    expect(calculateRent(e, { [e]: 0, [w]: 0 }, 9)).toBe(90)
  })
})

describe('purchases', () => {
  it('offers a decision on an unowned property, then buy deducts price and assigns owner', () => {
    const s = rollAndMove(setup(), [1, 2]) // Baltic
    expect(s.phase).toBe('decision')
    const bought = buy(s)
    expect(bought.players[0].cash).toBe(1440)
    expect(bought.owners[3]).toBe(0)
    expect(bought.phase).toBe('endTurn')
  })
  it('pass leaves the property unowned', () => {
    const s = pass(rollAndMove(setup(), [1, 2]))
    expect(s.owners[3]).toBeUndefined()
    expect(s.players[0].cash).toBe(1500)
  })
  it('refuses a purchase the player cannot afford', () => {
    const base = setup({}, {}, 1)
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], cash: 10 }, base.players[1]] }, [1, 1])
    expect(canBuy(s)).toBe(false)
    expect(buy(s)).toBe(s)
  })
  it('keeps ownership across turn changes', () => {
    const s = endTurn(buy(rollAndMove(setup(), [1, 2])))
    expect(s.current).toBe(1)
    expect(s.owners[3]).toBe(0)
  })
})

describe('paying rent', () => {
  it('moves rent from the lander to the owner', () => {
    const s = rollAndMove({ ...setup({ 3: 1 }) }, [2, 1]) // Baltic owned by Bob, rent 4
    expect(s.players[0].cash).toBe(1496)
    expect(s.players[1].cash).toBe(1504)
    expect(s.phase).toBe('endTurn')
  })
  it('does not charge the owner landing on their own property', () => {
    const s = rollAndMove(setup({ 3: 0 }), [2, 1])
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('endTurn')
  })
  it('records unpaid rent instead of going negative', () => {
    const base = setup({ 3: 1 })
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], cash: 1 }, base.players[1]] }, [2, 1])
    expect(s.players[0].cash).toBe(0)
    expect(s.players[1].cash).toBe(1501)
    expect(s.debts).toEqual([{ debtorId: 0, creditorId: 1, amount: 3 }])
  })
})

describe('turn flow', () => {
  it.each([[0, 3], [7, 2], [-1, 4], [1.5, 2]])('rejects invalid dice %s and %s', (first, second) => {
    expect(() => rollAndMove(setup(), [first, second])).toThrow(RangeError)
  })

  it('moves, wraps past GO collecting salary, and rotates players', () => {
    const base = setup()
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], position: 38 }, base.players[1]] }, [2, 3])
    expect(s.players[0].position).toBe(3)
    expect(s.players[0].cash).toBe(1700)
    expect(s.phase).toBe('decision')
    expect(endTurn(pass(s)).current).toBe(1)
  })
})

describe('new game', () => {
  it.each([2, 3, 4])('starts with %s players with distinct colours', (n) => {
    const g = createGame(Array.from({ length: n }, (_, i) => `P${i}`))
    expect(g.players).toHaveLength(n)
    expect(new Set(g.players.map((p) => p.color)).size).toBe(n)
    expect(g.players.every((p) => p.position === 0 && !p.inJail)).toBe(true)
  })
  it.each([1, 5])('rejects %s players', (n) => {
    expect(() => createGame(Array.from({ length: n }, (_, i) => `P${i}`))).toThrow(RangeError)
  })
  it('falls back to a default name for blank names', () => {
    expect(createGame(['  ', 'Bob']).players[0].name).toBe('Player 1')
  })
})

describe('doubles and Jail', () => {
  it('does not move anyone when a non-active phase is rolled', () => {
    const s = rollAndMove(setup({}, {}, 1), [1, 1])
    expect(rollAndMove(s, [1, 2])).toBe(s)
  })
  it('lets the same player roll again after doubles on a quiet space', () => {
    const s = rollAndMove(setup(), [3, 3]) // Oriental Avenue
    expect(s.phase).toBe('decision')
    const after = pass(s)
    expect(after.phase).toBe('roll')
    expect(after.current).toBe(0)
    expect(after.doublesCount).toBe(1)
  })
  it('requires the Buy/Pass decision before the doubles re-roll', () => {
    const s = rollAndMove(setup({}, {}, 1), [1, 1])
    expect(s.phase).toBe('decision')
    expect(rollAndMove(s, [1, 2])).toBe(s)
    const bought = buy(s)
    expect(bought.phase).toBe('roll')
    expect(bought.current).toBe(0)
    expect(bought.owners[3]).toBe(0)
  })
  it('re-rolls after doubles that land on rented property, after paying rent', () => {
    const s = rollAndMove(setup({ 3: 1 }, {}, 1), [1, 1])
    expect(s.players[0].cash).toBe(1496)
    expect(s.players[1].cash).toBe(1504)
    expect(s.phase).toBe('roll')
    expect(s.current).toBe(0)
  })
  it('re-rolls after doubles on a space with no action', () => {
    const s = rollAndMove(setup(), [1, 1]) // Community Chest at 2
    expect(s.players[0].position).toBe(2)
    expect(s.phase).toBe('roll')
  })
  it('a non-doubles roll after doubles ends the turn normally and resets the count', () => {
    let s = rollAndMove(setup(), [1, 1])
    s = rollAndMove(s, [1, 4]) // 2 -> 7 Chance
    expect(s.doublesCount).toBe(0)
    expect(s.phase).toBe('endTurn')
    expect(endTurn(s).current).toBe(1)
  })
  it('sends the player to Jail on three consecutive doubles and ends the turn', () => {
    let s = rollAndMove(setup(), [1, 1]) // 2 Chest
    s = rollAndMove(s, [2, 2]) // 6 Oriental -> decision
    s = pass(s)
    expect(s.phase).toBe('roll')
    s = rollAndMove(s, [3, 3])
    expect(s.players[0].position).toBe(JAIL_POSITION)
    expect(s.players[0].inJail).toBe(true)
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('endTurn')
    const n = endTurn(s)
    expect(n.current).toBe(1)
    expect(n.doublesCount).toBe(0)
  })
  it('does not buy or charge rent on the three-doubles roll', () => {
    const base = setup({ 12: 1 }, { doublesCount: 2 }, 6)
    const s = rollAndMove(base, [3, 3]) // would land on 12
    expect(s.players[0].position).toBe(JAIL_POSITION)
    expect(s.players[0].cash).toBe(1500)
    expect(s.players[1].cash).toBe(1500)
  })
  it('sends the player to Jail without salary when landing on Go To Jail', () => {
    const s = rollAndMove(setup({}, {}, 26), [2, 2])
    expect(s.players[0].position).toBe(JAIL_POSITION)
    expect(s.players[0].inJail).toBe(true)
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('endTurn')
  })
  it('awards exactly $200 when landing on GO', () => {
    const s = rollAndMove(setup({}, {}, 36), [1, 3])
    expect(s.players[0].position).toBe(0)
    expect(s.players[0].cash).toBe(1700)
  })
  it('awards salary once when doubles wrap past GO', () => {
    const s = rollAndMove(setup({}, {}, 38), [2, 2])
    expect(s.players[0].position).toBe(2)
    expect(s.players[0].cash).toBe(1700)
    expect(s.phase).toBe('roll')
  })
})
