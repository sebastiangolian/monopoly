import { describe, expect, it } from 'vitest'
import { validateGameState } from './persistence'
import { carryOut, getRaisePlan } from './raisePlan'
import { canPayDebt, createGame, mortgageProperty, sellColour } from './rules'
import type { GameState } from './state'

/** Ann owes Bob this much. */
const owing = (amount: number, over: Partial<GameState> = {}, cash = 40): GameState => {
  const base = createGame(['Ann', 'Bob'])
  return { ...base, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount }, players: base.players.map((player) => player.id === 0 ? { ...player, cash } : player), ...over }
}
const stepsOf = (game: GameState) => getRaisePlan(game)!.steps.map(({ type, propertyIndex }) => [type, propertyIndex])

describe('the way out of a debt', () => {
  it('mortgages single spaces before whole colours and buildings', () => {
    // Reading Railroad 100, States Avenue 70, the light blues with a house each.
    const game = owing(200, { owners: { 5: 0, 13: 0, 6: 0, 8: 0, 9: 0 }, buildings: { 6: 1, 8: 1, 9: 1 } })
    expect(stepsOf(game).sort()).toEqual([['mortgageProperty', 13], ['mortgageProperty', 5]])
    expect(getRaisePlan(game)).toMatchObject({ raised: 170, enough: true })
    const paid = carryOut(game, getRaisePlan(game)!)
    expect(canPayDebt(paid)).toBe(true)
    expect(paid.players[0].cash).toBe(210)
    expect(validateGameState(paid)).toBe(true)
  })

  it('leaves out what a larger mortgage made needless', () => {
    // Baltic Avenue (30) and then Boardwalk (200): the second is enough alone.
    expect(stepsOf(owing(230, { owners: { 3: 0, 39: 0 } }))).toEqual([['mortgageProperty', 39]])
    expect(stepsOf(owing(250, { owners: { 3: 0, 39: 0 } }))).toEqual([['mortgageProperty', 3], ['mortgageProperty', 39]])
  })

  it('sells buildings when mortgages are not enough, also a hotel without houses in the bank', () => {
    const houses = owing(120, { owners: { 1: 0, 3: 0 }, buildings: { 1: 2, 3: 2 } })
    expect(stepsOf(houses).filter(([type]) => type === 'sellBuilding')).toHaveLength(4)
    const full = owing(300, {
      owners: { 1: 0, 3: 0, 6: 1, 8: 1, 9: 1, 11: 1, 13: 1, 14: 1, 16: 1, 18: 1, 19: 1 },
      buildings: { 1: 'hotel', 3: 'hotel', 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4, 18: 2, 19: 2 },
    }, 100)
    expect(getRaisePlan(full)).toMatchObject({ enough: true, steps: [{ type: 'sellColour', spaces: [1, 3], amount: 250 }] })
    expect(canPayDebt(carryOut(full, getRaisePlan(full)!))).toBe(true)
  })

  it('tells when nothing helps, and is silent when nobody has to raise money', () => {
    expect(getRaisePlan(owing(500, { owners: { 5: 0 } }))).toMatchObject({ raised: 100, enough: false })
    expect(getRaisePlan(owing(500))).toEqual({ steps: [], raised: 0, enough: false })
    expect(getRaisePlan(owing(30))).toBeNull()
    expect(getRaisePlan(createGame(['Ann', 'Bob']))).toBeNull()
    const game = owing(100, { owners: { 5: 0 } })
    expect(getRaisePlan({ ...game, players: game.players.map((player) => ({ ...player, controller: 'computer', difficulty: 'normal' })) })).toBeNull()
  })

  it('pays every debt that can be paid at all, and never sells or mortgages in vain', () => {
    let seed = 3
    const random = (limit: number) => { seed = (seed * 48271) % 2147483647; return seed % limit }
    const colours = [[1, 3], [6, 8, 9], [11, 13, 14], [37, 39]]
    let paid = 0
    for (let round = 0; round < 300; round++) {
      const owners: Record<number, number> = {}
      const buildings: Record<number, number | 'hotel'> = {}
      for (const colour of colours) {
        const level = random(6)
        if (random(2)) for (const index of colour) { owners[index] = 0; if (level) buildings[index] = level === 5 ? 'hotel' : level }
        else for (const index of colour) if (random(2)) owners[index] = random(2)
      }
      for (const index of [5, 12, 15, 25]) if (random(2)) owners[index] = 0
      const game = owing(50 + random(1500), { owners, buildings, mortgaged: [5, 15].filter((index) => owners[index] === 0 && random(2)) } as Partial<GameState>)
      const plan = getRaisePlan(game)!
      // Everything sold and mortgaged, one by one.
      let all = game
      for (const index of Object.keys(owners).map(Number)) all = sellColour(all, index)
      for (const index of Object.keys(owners).map(Number)) all = mortgageProperty(all, index)
      expect(plan.enough).toBe(canPayDebt(all))
      const after = carryOut(game, plan)
      expect(after.players[0].cash - 40).toBe(plan.raised)
      expect(canPayDebt(after)).toBe(plan.enough)
      if (!plan.enough) { expect(after.players[0].cash).toBe(all.players[0].cash); continue }
      paid++
      // Without any of the mortgages the money would not be enough.
      for (const { type, amount } of plan.steps) if (type === 'mortgageProperty') expect(after.players[0].cash - amount).toBeLessThan(game.debt!.amount)
    }
    expect(paid).toBeGreaterThan(80)
  })
})
