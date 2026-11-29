import { describe, expect, it } from 'vitest'
import { SPACES } from '../board/spaces'
import { buy, calculateRent, canBuy, createGame, endTurn, pass, rollAndMove } from './rules'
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
    const s = rollAndMove(setup({}, {}, 1), [1, 1]) // Baltic
    expect(s.phase).toBe('decision')
    const bought = buy(s)
    expect(bought.players[0].cash).toBe(1440)
    expect(bought.owners[3]).toBe(0)
    expect(bought.phase).toBe('endTurn')
  })
  it('pass leaves the property unowned', () => {
    const s = pass(rollAndMove(setup({}, {}, 1), [1, 1]))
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
    const s = endTurn(buy(rollAndMove(setup({}, {}, 1), [1, 1])))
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
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], position: 38 }, base.players[1]] }, [2, 2])
    expect(s.players[0].position).toBe(2)
    expect(s.players[0].cash).toBe(1700)
    expect(endTurn(s).current).toBe(1)
  })
})
