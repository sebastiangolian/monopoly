import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { acceptTrade, createGame, proposeTrade } from '../rules'
import type { GameState, TradeAssets } from '../state'
import { advanceComputerState, getComputerActorId } from './driver'
import { cashToAgree, tradeRefusal } from './trade-strategy'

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

describe('selling to a computer', () => {
  const orange = getEdition('usa').colourGroups.orange.map((id) => getEdition('usa').spaces.findIndex((entry) => entry.id === id))

  it.each(['easy', 'normal', 'hard'] as const)('never lets a person buy a street back for less than an %s computer paid', (difficulty) => {
    const base = mixedState()
    const last = orange[2]
    const state: GameState = {
      ...base,
      current: 1,
      phase: 'endTurn',
      owners: { [orange[0]]: 1, [orange[1]]: 1, [last]: 0 },
      players: base.players.map((player) => ({ ...player, cash: 2000, ...(player.id === 1 ? { difficulty } : {}) })),
      computerTradeTracking: { turnPlayerId: 1, proposalsThisTurn: 0, rejectedOffers: [] },
    }
    const offered = advanceComputerState(state, () => 0.9)
    expect(offered.trade?.request.properties).toEqual([last])
    const paid = offered.trade!.offer.cash
    const sold: GameState = { ...acceptTrade(offered, 0), current: 0, phase: 'roll' }
    expect(tradeRefusal(sold, 0, 1, { ...empty, cash: paid }, { ...empty, properties: [last] })).not.toBeNull()
  })

  it('takes the mortgage off the price', () => {
    const base = mixedState()
    const least = (mortgaged: number[]) => {
      const state: GameState = { ...base, owners: { [orange[0]]: 0 }, mortgaged }
      let cash = 0
      while (tradeRefusal(state, 0, 1, { ...empty, properties: [orange[0]] }, { ...empty, cash: cash + 1 }) === null) cash++
      return cash
    }
    // St. James Place costs $180: $90 pays the mortgage off, $9 is the interest.
    expect(least([]) - least([orange[0]])).toBeGreaterThanOrEqual(90)
  })
})

describe('the sum a computer would take', () => {
  const [first, second, third] = getEdition('usa').colourGroups.orange.map((id) => getEdition('usa').spaces.findIndex((entry) => entry.id === id))
  const table = (owners: Record<number, number>, cash = 1500): GameState => {
    const base = mixedState()
    return { ...base, current: 0, phase: 'roll', owners, players: base.players.map((player) => ({ ...player, cash })) }
  }

  it('is the least round sum that is accepted', () => {
    const state = table({ [first]: 1 })
    const request = { ...empty, properties: [first] }
    const price = cashToAgree(state, 0, 1, empty, request)!
    expect(price.request).toBe(0)
    expect(price.offer % 10).toBe(0)
    expect(tradeRefusal(state, 0, 1, { ...empty, cash: price.offer }, request)).toBeNull()
    expect(tradeRefusal(state, 0, 1, { ...empty, cash: price.offer - 10 }, request)).not.toBeNull()
    expect(cashToAgree(state, 0, 1, { ...empty, cash: price.offer }, request)).toBeNull()
  })

  it('first lowers what is asked for', () => {
    const state = table({ [first]: 0 })
    const price = cashToAgree(state, 0, 1, { ...empty, properties: [first] }, { ...empty, cash: 1000 })!
    expect(price.offer).toBe(0)
    expect(price.request).toBeGreaterThan(100)
    expect(price.request).toBeLessThan(1000)
    expect(tradeRefusal(state, 0, 1, { ...empty, properties: [first] }, { ...empty, cash: price.request })).toBeNull()
    expect(tradeRefusal(state, 0, 1, { ...empty, properties: [first] }, { ...empty, cash: price.request + 10 })).not.toBeNull()
  })

  it('is higher for the last street of a colour, and nothing when the cash is not enough', () => {
    const last = { ...empty, properties: [third] }
    const plain = cashToAgree(table({ [third]: 1 }, 5000), 0, 1, empty, last)!
    const whole = cashToAgree(table({ [first]: 0, [second]: 0, [third]: 1 }, 5000), 0, 1, empty, last)!
    expect(whole.offer).toBeGreaterThan(plain.offer)
    expect(cashToAgree(table({ [third]: 1 }, 50), 0, 1, empty, last)).toBeNull()
  })

  it('leaves the interest for a mortgaged street, which is due at once', () => {
    const boardwalk = 39
    const request = { ...empty, properties: [boardwalk] }
    const free = cashToAgree({ ...table({ [boardwalk]: 1 }, 5000), mortgaged: [boardwalk] }, 0, 1, empty, request)!.offer
    // $400 is the price: $200 the mortgage, $20 the interest.
    const exact = { ...table({ [boardwalk]: 1 }, free), mortgaged: [boardwalk] }
    expect(cashToAgree(exact, 0, 1, empty, request)).toBeNull()
    const enough = { ...table({ [boardwalk]: 1 }, free + 20), mortgaged: [boardwalk] }
    const price = cashToAgree(enough, 0, 1, empty, request)!
    const done = advanceComputerState(proposeTrade(enough, 0, 1, { ...empty, cash: price.offer }, request))
    expect(done.owners[boardwalk]).toBe(0)
    expect(done.debt).toBeNull()
  })

  it('never advises paying for nothing', () => {
    expect(cashToAgree(table({}), 0, 1, empty, { ...empty, cash: 100 })).toBeNull()
    expect(cashToAgree(table({ [first]: 0 }), 0, 1, { ...empty, properties: [first] }, { ...empty, cash: 2000 })?.offer ?? 0).toBe(0)
  })
})
