import { describe, expect, it } from 'vitest'
import { INCOME_TAX_AMOUNT, LUXURY_TAX_AMOUNT, SPACES, mortgageInterest, mortgageValue, unmortgageCost } from '../board/spaces'
import { CARDS } from './cards'
import {
  JAIL_BAIL,
  JAIL_POSITION,
  buy,
  buildHouse,
  sellBuilding,
  buildHotel,
  availableHouseSupply,
  availableHotelSupply,
  MAX_HOUSES,
  MAX_HOTELS,
  mortgageProperty,
  unmortgageProperty,
  calculateRent,
  chargePayment,
  canBuy,
  canPayBail,
  canPayDebt,
  createGame,
  declareBankruptcy,
  endTurn,
  pass,
  startAuction,
  placeAuctionBid,
  dropOutOfAuction,
  payBail,
  payRent,
  payDebt,
  rollAndMove,
  rollForDoubles,
  transferMoney,
  proposeTrade,
  validateTrade,
  acceptTrade,
  rejectTrade,
  useJailCard,
} from './rules'
import { playersAfterActiveInTurnOrder } from './state'
import { HOUSE_COST_BY_GROUP, PROPERTY_RENT } from './rents'
import type { GameState, TradeAssets } from './state'

const idx = (name: string) => SPACES.findIndex((s) => s.name === name)

describe('mortgage values', () => {
  it('calculates half the purchase price for every property, railroad and utility', () => {
    const purchasable = SPACES.filter((space) => 'price' in space)
    expect(purchasable.map((space) => mortgageValue(space))).toEqual(
      purchasable.map((space) => space.price / 2),
    )
    expect(purchasable.some((space) => space.type === 'property')).toBe(true)
    expect(purchasable.some((space) => space.type === 'railroad')).toBe(true)
    expect(purchasable.some((space) => space.type === 'utility')).toBe(true)
  })

  it('calculates the unmortgage cost as mortgage principal plus 10% interest', () => {
    const purchasable = SPACES.filter((space) => 'price' in space)
    expect(purchasable.map((space) => unmortgageCost(space))).toEqual(
      purchasable.map((space) => mortgageValue(space) + mortgageInterest(space)),
    )
    const mediterranean = SPACES.find((space) => space.name === 'Mediterranean Avenue')
    expect(mediterranean && 'price' in mediterranean ? unmortgageCost(mediterranean) : 0).toBe(33)
  })

  it.each(['Baltic Avenue', 'Reading Railroad', 'Electric Company'])(
    'calculates mortgage interest and release cost for %s',
    (name) => {
      const space = SPACES.find((candidate) => candidate.name === name)
      expect(space && 'price' in space ? mortgageInterest(space) : 0).toBe(
        name === 'Baltic Avenue' ? 3 : name === 'Reading Railroad' ? 10 : 8,
      )
      expect(space && 'price' in space ? unmortgageCost(space) : 0).toBe(
        name === 'Baltic Avenue' ? 33 : name === 'Reading Railroad' ? 110 : 83,
      )
    },
  )

  it('rounds fractional interest up to the next whole currency unit', () => {
    const parkPlace = SPACES.find((space) => space.name === 'Park Place')
    expect(parkPlace && 'price' in parkPlace ? mortgageValue(parkPlace) : 0).toBe(175)
    expect(parkPlace && 'price' in parkPlace ? unmortgageCost(parkPlace) : 0).toBe(193)
  })
})

describe('mortgage property', () => {
  it('rejects mortgaging any street in a colour group while a building remains', () => {
    const [target, neighbour] = SPACES
      .map((space, index) => ({ space, index }))
      .filter(({ space }) => space.type === 'property' && space.group === 'brown')
      .map(({ index }) => index)
    const houseState = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 1 },
    })
    expect(mortgageProperty(houseState, neighbour)).toBe(houseState)
    expect(mortgageProperty(houseState, target)).toBe(houseState)

    const hotelState = {
      ...houseState,
      buildings: { [target]: 'hotel' as const },
    }
    expect(mortgageProperty(hotelState, neighbour)).toBe(hotelState)
  })

  it('allows mortgaging a street after every building in its colour group is sold', () => {
    const [target, neighbour] = SPACES
      .map((space, index) => ({ space, index }))
      .filter(({ space }) => space.type === 'property' && space.group === 'brown')
      .map(({ index }) => index)
    const state = setup({ [target]: 0, [neighbour]: 0 })
    const mortgaged = mortgageProperty(state, target)
    expect(mortgaged.mortgaged).toEqual([target])
    expect(mortgaged.players[0].cash).toBe(state.players[0].cash + mortgageValue(SPACES[target] as Extract<typeof SPACES[number], { type: 'property' }>))
  })

  it('keeps railroad and utility mortgages available regardless of street development', () => {
    const street = SPACES.findIndex((space) => space.type === 'property' && space.group === 'brown')
    const railroad = idx('Reading Railroad')
    const utility = idx('Electric Company')
    const state = setup({ [street]: 0, [railroad]: 0, [utility]: 0 }, {
      buildings: { [street]: 2 },
    })
    expect(mortgageProperty(state, railroad).mortgaged).toEqual([railroad])
    expect(mortgageProperty(state, utility).mortgaged).toEqual([utility])
  })
})

function setup(owners: Record<number, number> = {}, patch: Partial<GameState> = {}, firstPlayerPosition = 0) {
  const game = createGame(['Ann', 'Bob'])
  return {
    ...game,
    players: game.players.map((player) => player.id === 0 ? { ...player, position: firstPlayerPosition } : player),
    // Empty decks keep these tests about movement/rent: card spaces then do nothing.
    decks: { chance: { draw: [], discard: [] }, communityChest: { draw: [], discard: [] } },
    owners,
    ...patch,
  }
}


describe('selling buildings', () => {
  const groupFor = (name: string) => {
    const space = SPACES[idx(name)]
    if (space.type !== 'property') throw new Error(`${name} is not a street`)
    return SPACES.map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
      .map(({ index }) => index)
  }

  it('sells houses for half their group building cost and removes the last house entry', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 2, [neighbour]: 2 },
    })
    const sold = sellBuilding(state, target)
    expect(sold.players[0].cash).toBe(1525)
    expect(sold.buildings).toEqual({ [target]: 1, [neighbour]: 2 })
    const last = sellBuilding({ ...sold, buildings: { [target]: 1, [neighbour]: 1 } }, target)
    expect(last.buildings).toEqual({ [neighbour]: 1 })
  })

  it('only allows selling from the highest developed street to preserve even building', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 2, [neighbour]: 1 },
    })
    expect(sellBuilding(state, neighbour)).toBe(state)
    expect(sellBuilding(state, target).buildings).toEqual({ [target]: 1, [neighbour]: 1 })
  })

  it('exchanges a hotel for four houses and pays half the house cost', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 'hotel', [neighbour]: 4 },
    })
    const sold = sellBuilding(state, target)
    expect(sold.players[0].cash).toBe(1525)
    expect(sold.buildings).toEqual({ [target]: 4, [neighbour]: 4 })
    expect(availableHouseSupply(sold)).toBe(24)
    expect(availableHotelSupply(sold)).toBe(12)
  })

  it('keeps the hotel intact when houses are unavailable but allows selling in another colour group', () => {
    const [hotelStreet, hotelNeighbour] = groupFor('Baltic Avenue')
    const [otherStreet, otherNeighbour, otherThird] = groupFor('Oriental Avenue')
    const otherDevelopedStreets = SPACES.map((space, index) => ({ space, index }))
      .filter(({ space, index }) =>
        space.type === 'property' &&
        ![hotelStreet, hotelNeighbour, otherStreet, otherNeighbour, otherThird].includes(index),
      )
      .slice(0, 6)
    const buildings = {
      ...Object.fromEntries(otherDevelopedStreets.map(({ index }) => [index, 4 as const])),
      [hotelStreet]: 'hotel' as const,
      [hotelNeighbour]: 4 as const,
      [otherStreet]: 4 as const,
      [otherNeighbour]: 2 as const,
      [otherThird]: 2 as const,
    }
    const owners = {
      [hotelStreet]: 0,
      [hotelNeighbour]: 0,
      [otherStreet]: 0,
      [otherNeighbour]: 0,
      [otherThird]: 0,
      ...Object.fromEntries(otherDevelopedStreets.map(({ index }) => [index, 0])),
    }
    const state = setup(owners, { buildings })
    expect(availableHouseSupply(state)).toBe(0)
    expect(sellBuilding(state, hotelStreet)).toBe(state)
    const soldHouse = sellBuilding(state, otherStreet)
    expect(soldHouse.buildings[hotelStreet]).toBe('hotel')
    expect(soldHouse.buildings[otherStreet]).toBe(3)
    expect(soldHouse.players[0].cash).toBe(1525)
  })

  it('preserves even building when converting a hotel back into four houses', () => {
    const [hotelStreet, hotelNeighbour] = groupFor('Baltic Avenue')
    const state = setup({ [hotelStreet]: 0, [hotelNeighbour]: 0 }, {
      buildings: { [hotelStreet]: 'hotel', [hotelNeighbour]: 2 },
    })
    expect(sellBuilding(state, hotelStreet)).toBe(state)
  })

  it('rejects selling a hotel when the bank cannot supply four houses', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const otherStreets = SPACES.map((space, index) => ({ space, index }))
      .filter(({ space, index }) => space.type === 'property' && index !== target && index !== neighbour)
      .slice(0, 7)
    const buildings = {
      ...Object.fromEntries(otherStreets.map(({ index }) => [index, 4 as const])),
      [target]: 'hotel' as const,
      [neighbour]: 4 as const,
    }
    const state = setup({ [target]: 0, [neighbour]: 0 }, { buildings })
    expect(availableHouseSupply(state)).toBe(0)
    expect(sellBuilding(state, target)).toBe(state)
  })

  it('rejects invalid ownership, mortgage, phase and debt states', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const base = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 1, [neighbour]: 1 },
    })
    expect(sellBuilding({ ...base, owners: { [target]: 1, [neighbour]: 1 } }, target).buildings).toEqual(base.buildings)
    expect(sellBuilding({ ...base, mortgaged: [neighbour] }, target)).toEqual({ ...base, mortgaged: [neighbour] })
    expect(sellBuilding({ ...base, phase: 'decision' }, target)).toEqual({ ...base, phase: 'decision' })
    const debtState = {
      ...base,
      phase: 'debt' as const,
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
    }
    expect(sellBuilding(debtState, target).players[0].cash).toBe(1525)
    expect(sellBuilding({ ...debtState, debt: null }, target)).toEqual({ ...debtState, debt: null })
  })
})

describe('building houses', () => {
  const groupFor = (name: string) => {
    const space = SPACES[idx(name)]
    if (space.type !== 'property') throw new Error(`${name} is not a street`)
    return SPACES.map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
      .map(({ index }) => index)
  }

  it('requires ownership of the complete colour group', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const incomplete = setup({ [target]: 0 }, { phase: 'roll' })
    expect(buildHouse(incomplete, target)).toBe(incomplete)

    const complete = setup({ [target]: 0, [neighbour]: 0 }, { phase: 'roll' })
    expect(buildHouse(complete, target).buildings[target]).toBe(1)
  })

  it('rejects building when any property in the colour group is mortgaged', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup(
      { [target]: 0, [neighbour]: 0 },
      { phase: 'roll', mortgaged: [neighbour] },
    )
    expect(buildHouse(state, target)).toBe(state)
  })

  it.each(['debt', 'gameOver'] as const)('rejects building during the %s phase', (phase) => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, { phase })
    expect(buildHouse(state, target)).toBe(state)
  })

  it('enforces even building after the attempted purchase', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const uneven = setup(
      { [target]: 0, [neighbour]: 0 },
      { phase: 'roll', buildings: { [target]: 1 } },
    )
    expect(buildHouse(uneven, target)).toBe(uneven)

    const even = setup(
      { [target]: 0, [neighbour]: 0 },
      { phase: 'roll', buildings: { [target]: 1, [neighbour]: 1 } },
    )
    expect(buildHouse(even, target).buildings[target]).toBe(2)
  })

  it('does not allow a fifth house on a street', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup(
      { [target]: 0, [neighbour]: 0 },
      { phase: 'roll', buildings: { [target]: 4, [neighbour]: 4 } },
    )
    expect(buildHouse(state, target)).toBe(state)
  })

  it.each([
    ['Mediterranean Avenue', 50],
    ['Baltic Avenue', 50],
    ['Oriental Avenue', 50],
    ['Vermont Avenue', 50],
    ['St. Charles Place', 100],
    ['St. James Place', 100],
    ['States Avenue', 100],
    ['Kentucky Avenue', 150],
    ['Atlantic Avenue', 150],
    ['Ventnor Avenue', 150],
    ['Pacific Avenue', 200],
    ['North Carolina Avenue', 200],
    ['Park Place', 200],
    ['Boardwalk', 200],
  ])('charges the correct group house cost for %s', (name, cost) => {
    const target = idx(name)
    const group = groupFor(name)
    const owners = Object.fromEntries(group.map((index) => [index, 0]))
    const state = setup(owners, { phase: 'roll' })
    const next = buildHouse(state, target)
    expect(next.buildings[target]).toBe(1)
    expect(next.players[0].cash).toBe(state.players[0].cash - cost)
  })

  it('accepts exact available cash and rejects insufficient cash without changing state', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const owners = { [target]: 0, [neighbour]: 0 }
    const exact = setup(owners, {
      phase: 'roll',
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, cash: HOUSE_COST_BY_GROUP.brown } : player,
      ),
    })
    const built = buildHouse(exact, target)
    expect(built.players[0].cash).toBe(0)
    expect(built.buildings[target]).toBe(1)

    const short = setup(owners, {
      phase: 'roll',
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, cash: HOUSE_COST_BY_GROUP.brown - 1 } : player,
      ),
    })
    expect(buildHouse(short, target)).toBe(short)
  })

  it('tracks the 32-house bank supply and blocks construction when exhausted', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const otherStreets = SPACES.map((space, index) => ({ space, index }))
      .filter(({ space }) => space.type === 'property' && space.name !== 'Baltic Avenue' && space.name !== 'Mediterranean Avenue')
      .slice(0, 8)
    const fullBankBuildings = Object.fromEntries(otherStreets.map(({ index }) => [index, 4])) as GameState['buildings']
    const owners = { [target]: 0, [neighbour]: 0 }
    const exhausted = setup(owners, { phase: 'roll', buildings: fullBankBuildings })
    expect(MAX_HOUSES).toBe(32)
    expect(availableHouseSupply(exhausted)).toBe(0)
    expect(buildHouse(exhausted, target)).toBe(exhausted)

    const oneRemaining = setup(owners, {
      phase: 'roll',
      buildings: { ...fullBankBuildings, [otherStreets[0].index]: 3 },
    })
    expect(availableHouseSupply(oneRemaining)).toBe(1)
    const built = buildHouse(oneRemaining, target)
    expect(availableHouseSupply(built)).toBe(0)
    expect(built.buildings[target]).toBe(1)
  })
})

describe('hotel supply', () => {
  it('starts a new game with all twelve hotels available', () => {
    const game = createGame(['Ann', 'Bob'])
    expect(MAX_HOTELS).toBe(12)
    expect(availableHotelSupply(game)).toBe(12)
  })

  it('derives available hotels from placed hotels without counting houses', () => {
    const game = createGame(['Ann', 'Bob'])
    const withHotels = {
      ...game,
      buildings: { 1: 'hotel' as const, 3: 'hotel' as const, 5: 4 as const, 7: 2 as const },
    }
    expect(availableHotelSupply(withHotels)).toBe(10)
    expect(availableHotelSupply({ ...withHotels, buildings: { ...withHotels.buildings, 9: 'hotel' } })).toBe(9)
    expect(availableHotelSupply({ ...withHotels, buildings: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i, 'hotel'])) })).toBe(0)
  })
})

describe('building hotels', () => {
  const groupFor = (name: string) => {
    const space = SPACES[idx(name)]
    if (space.type !== 'property') throw new Error(`${name} is not a street`)
    return SPACES.map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
      .map(({ index }) => index)
  }

  it('upgrades a four-house street, charges the group house cost and returns four houses to the bank', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      phase: 'roll',
      buildings: { [target]: 4, [neighbour]: 4 },
    })
    const next = buildHotel(state, target)
    expect(next.buildings[target]).toBe('hotel')
    expect(next.buildings[neighbour]).toBe(4)
    expect(next.players[0].cash).toBe(state.players[0].cash - HOUSE_COST_BY_GROUP.brown)
    expect(availableHouseSupply(next)).toBe(availableHouseSupply(state) + 4)
    expect(availableHotelSupply(next)).toBe(availableHotelSupply(state) - 1)
  })

  it('allows an upgrade when every other street in the group already has a hotel', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      phase: 'roll',
      buildings: { [target]: 4, [neighbour]: 'hotel' },
    })
    expect(buildHotel(state, target).buildings[target]).toBe('hotel')
  })

  it('requires ownership of the complete colour group and four houses on the target street', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const incomplete = setup({ [target]: 0 }, { buildings: { [target]: 4 } })
    expect(buildHotel(incomplete, target)).toBe(incomplete)

    const notFullyDeveloped = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 3, [neighbour]: 4 },
    })
    expect(buildHotel(notFullyDeveloped, target)).toBe(notFullyDeveloped)

    const unevenGroup = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 4 },
    })
    expect(buildHotel(unevenGroup, target)).toBe(unevenGroup)
  })

  it('rejects hotel upgrades when a group property is mortgaged or the phase blocks building', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const mortgaged = setup({ [target]: 0, [neighbour]: 0 }, {
      buildings: { [target]: 4, [neighbour]: 4 },
      mortgaged: [neighbour],
    })
    expect(buildHotel(mortgaged, target)).toBe(mortgaged)

    for (const phase of ['debt', 'gameOver'] as const) {
      const blocked = setup({ [target]: 0, [neighbour]: 0 }, {
        phase,
        buildings: { [target]: 4, [neighbour]: 4 },
      })
      expect(buildHotel(blocked, target)).toBe(blocked)
    }
  })

  it('blocks hotel upgrades when all twelve bank hotels are already in use', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const hotelStreets = SPACES.map((space, index) => ({ space, index }))
      .filter(({ space, index }) => space.type === 'property' && index !== target && index !== neighbour)
      .slice(0, MAX_HOTELS)
    const buildings = {
      ...Object.fromEntries(hotelStreets.map(({ index }) => [index, 'hotel' as const])),
      [target]: 4 as const,
      [neighbour]: 4 as const,
    }
    const exhausted = setup({ [target]: 0, [neighbour]: 0 }, { phase: 'roll', buildings })
    expect(availableHotelSupply(exhausted)).toBe(0)
    expect(buildHotel(exhausted, target)).toBe(exhausted)

    const oneHotelAvailable = setup({ [target]: 0, [neighbour]: 0 }, {
      phase: 'roll',
      buildings: { ...buildings, [hotelStreets[0].index]: 4 },
    })
    expect(availableHotelSupply(oneHotelAvailable)).toBe(1)
    const upgraded = buildHotel(oneHotelAvailable, target)
    expect(upgraded.buildings[target]).toBe('hotel')
    expect(availableHotelSupply(upgraded)).toBe(0)
  })

  it.each([
    ['Baltic Avenue', 50],
    ['Oriental Avenue', 50],
    ['St. Charles Place', 100],
    ['St. James Place', 100],
    ['Kentucky Avenue', 150],
    ['Atlantic Avenue', 150],
    ['Pacific Avenue', 200],
    ['Park Place', 200],
  ])('charges the correct hotel upgrade cost for %s', (name, cost) => {
    const target = idx(name)
    const space = SPACES[target]
    if (space.type !== 'property') throw new Error(`${name} is not a street`)
    const group = SPACES.map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
      .map(({ index }) => index)
    const owners = Object.fromEntries(group.map((index) => [index, 0]))
    const buildings = Object.fromEntries(group.map((index) => [index, 4])) as GameState['buildings']
    const state = setup(owners, { phase: 'roll', buildings })
    const upgraded = buildHotel(state, target)
    expect(upgraded.buildings[target]).toBe('hotel')
    expect(upgraded.players[0].cash).toBe(state.players[0].cash - cost)
  })

  it('accepts exact upgrade cash and rejects one dollar less without changing any state', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const owners = { [target]: 0, [neighbour]: 0 }
    const exact = setup(owners, {
      phase: 'roll',
      buildings: { [target]: 4, [neighbour]: 4 },
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, cash: HOUSE_COST_BY_GROUP.brown } : player,
      ),
    })
    const upgraded = buildHotel(exact, target)
    expect(upgraded.players[0].cash).toBe(0)
    expect(upgraded.buildings[target]).toBe('hotel')
    expect(availableHouseSupply(upgraded)).toBe(availableHouseSupply(exact) + 4)

    const short = {
      ...exact,
      players: exact.players.map((player) => player.id === 0 ? { ...player, cash: HOUSE_COST_BY_GROUP.brown - 1 } : player),
    }
    expect(buildHotel(short, target)).toBe(short)
  })

  it('rejects upgrading a street that already has a hotel', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      phase: 'roll',
      buildings: { [target]: 'hotel', [neighbour]: 4 },
    })
    expect(buildHotel(state, target)).toBe(state)
  })

  it('rejects a group owned by another player and a bankrupt owner', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const otherOwner = setup({ [target]: 1, [neighbour]: 1 }, {
      phase: 'roll',
      buildings: { [target]: 4, [neighbour]: 4 },
    })
    expect(buildHotel(otherOwner, target)).toBe(otherOwner)

    const bankrupt = setup({ [target]: 0, [neighbour]: 0 }, {
      phase: 'roll',
      buildings: { [target]: 4, [neighbour]: 4 },
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, bankrupt: true } : player,
      ),
    })
    expect(buildHotel(bankrupt, target)).toBe(bankrupt)
  })

  it.each(['jail', 'roll', 'decision', 'endTurn'] as const)('permits a hotel upgrade during the %s building phase', (phase) => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      phase,
      buildings: { [target]: 4, [neighbour]: 4 },
    })
    expect(buildHotel(state, target).buildings[target]).toBe('hotel')
  })

  it.each(['debt', 'gameOver'] as const)('rejects a hotel upgrade during %s without changing cash or buildings', (phase) => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      phase,
      buildings: { [target]: 4, [neighbour]: 4 },
    })
    expect(buildHotel(state, target)).toBe(state)
  })

  it('reuses four houses returned by a hotel upgrade for another fully owned group', () => {
    const [hotelTarget, hotelNeighbour] = groupFor('Baltic Avenue')
    const reuseGroup = groupFor('Park Place')
    const fullHouseStreets = SPACES.map((space, index) => ({ space, index }))
      .filter(({ space, index }) => space.type === 'property' &&
        ![hotelTarget, hotelNeighbour, ...reuseGroup].includes(index))
      .slice(0, 4)
    const extraHouseStreet = SPACES.map((space, index) => ({ space, index }))
      .find(({ space, index }) => space.type === 'property' &&
        ![hotelTarget, hotelNeighbour, ...reuseGroup, ...fullHouseStreets.map(({ index }) => index)].includes(index))!
    const buildings = {
      ...Object.fromEntries(fullHouseStreets.map(({ index }) => [index, 4 as const])),
      [extraHouseStreet.index]: 2 as const,
      [hotelTarget]: 4 as const,
      [hotelNeighbour]: 4 as const,
      [reuseGroup[0]]: 3 as const,
      [reuseGroup[1]]: 3 as const,
    }
    const owners = Object.fromEntries([
      hotelTarget, hotelNeighbour, ...reuseGroup,
      ...fullHouseStreets.map(({ index }) => index),
      extraHouseStreet.index,
    ].map((index) => [index, 0]))
    const exhausted = setup(owners, { phase: 'roll', buildings })
    expect(availableHouseSupply(exhausted)).toBe(0)

    const hotelBuilt = buildHotel(exhausted, hotelTarget)
    expect(availableHouseSupply(hotelBuilt)).toBe(4)
    const reused = buildHouse(hotelBuilt, reuseGroup[0])
    expect(reused.buildings[reuseGroup[0]]).toBe(4)
    expect(availableHouseSupply(reused)).toBe(3)
  })

  it('requires enough cash for the group-specific house cost', () => {
    const [target, neighbour] = groupFor('Baltic Avenue')
    const state = setup({ [target]: 0, [neighbour]: 0 }, {
      phase: 'roll',
      buildings: { [target]: 4, [neighbour]: 4 },
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, cash: HOUSE_COST_BY_GROUP.brown - 1 } : player,
      ),
    })
    expect(buildHotel(state, target)).toBe(state)
  })
})

describe('unmortgaging', () => {
  it('charges the full unmortgage cost and removes the mortgage', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, { mortgaged: [index] })
    const next = unmortgageProperty(state, index)
    expect(next.players[0].cash).toBe(1467)
    expect(next.mortgaged).toEqual([])
    expect(next.owners[index]).toBe(0)
    expect(next.message).toContain('for 33.')
  })

  it('allows the owner to pay the exact unmortgage cost', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, {
      mortgaged: [index],
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0 ? { ...player, cash: 33 } : player),
    })
    const next = unmortgageProperty(state, index)
    expect(next.players[0].cash).toBe(0)
    expect(next.mortgaged).toEqual([])
  })

  it('preserves other mortgages and ownership when one property is released', () => {
    const baltic = idx('Baltic Avenue')
    const mediterranean = idx('Mediterranean Avenue')
    const state = setup({ [baltic]: 0, [mediterranean]: 0 }, { mortgaged: [baltic, mediterranean] })
    const next = unmortgageProperty(state, baltic)

    expect(next.owners).toEqual(state.owners)
    expect(next.mortgaged).toEqual([mediterranean])
    expect(calculateRent(baltic, next.owners, 7, next.mortgaged)).toBe(8)
    expect(next.players[0].cash).toBe(1467)
  })

  it.each(['Baltic Avenue', 'Reading Railroad', 'Electric Company'])(
    'unmortgages a %s when the owner has exactly enough cash',
    (name) => {
      const index = idx(name)
      const space = SPACES[index]
      if (!('price' in space)) throw new Error(`Expected ${name} to be purchasable`)
      const cost = unmortgageCost(space)
      const state = setup({ [index]: 0 }, {
        mortgaged: [index],
        players: createGame(['Ann', 'Bob']).players.map((player) =>
          player.id === 0 ? { ...player, cash: cost } : player,
        ),
      })

      const next = unmortgageProperty(state, index)

      expect(next.players[0].cash).toBe(0)
      expect(next.owners[index]).toBe(0)
      expect(next.mortgaged).toEqual([])
    },
  )

  it('does not change cash or mortgage status when the owner cannot afford it', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, {
      mortgaged: [index],
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0 ? { ...player, cash: 32 } : player),
    })
    expect(unmortgageProperty(state, index)).toBe(state)
  })

  it.each([-1, SPACES.length, idx('GO'), idx('Income Tax')])('does not unmortgage invalid or non-purchasable space %i', (index) => {
    const state = setup({}, { mortgaged: [idx('Baltic Avenue')] })
    expect(unmortgageProperty(state, index)).toBe(state)
  })

  it('does not unmortgage an unowned or already unmortgaged space', () => {
    const index = idx('Baltic Avenue')
    expect(unmortgageProperty(setup(), index)).toEqual(setup())
    expect(unmortgageProperty(setup({ [index]: 0 }), index)).toEqual(setup({ [index]: 0 }))
  })

  it('does not unmortgage property owned by a bankrupt player', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, {
      mortgaged: [index],
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0 ? { ...player, bankrupt: true } : player),
    })
    expect(unmortgageProperty(state, index)).toBe(state)
  })

  it.each(['roll', 'endTurn'] as const)('allows only the active owner to unmortgage during %s', (phase) => {
    const index = idx('Baltic Avenue')
    const other = idx('Oriental Avenue')
    const state = setup({ [index]: 0, [other]: 1 }, { mortgaged: [index, other], phase })
    expect(unmortgageProperty(state, index).mortgaged).toEqual([other])
    expect(unmortgageProperty(state, other)).toBe(state)
  })

  it('allows the debtor to unmortgage during debt resolution', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, {
      phase: 'debt',
      mortgaged: [index],
      debt: { debtorId: 0, creditorId: null, amount: 10 },
    })
    const next = unmortgageProperty(state, index)
    expect(next.players[0].cash).toBe(1467)
    expect(next.mortgaged).toEqual([])
    expect(next.debt).toEqual(state.debt)
  })

  it('rejects unmortgaging outside the permitted phases', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, { phase: 'decision', mortgaged: [index] })
    expect(unmortgageProperty(state, index)).toBe(state)
  })

  it('does not allow another player to unmortgage during debt resolution', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 1 }, {
      current: 0,
      phase: 'debt',
      mortgaged: [index],
      debt: { debtorId: 0, creditorId: null, amount: 10 },
    })
    expect(unmortgageProperty(state, index)).toBe(state)
  })
})

describe('rent calculation', () => {
  it('defines a rent table for every street and no non-street space', () => {
    const streetIndices = SPACES.flatMap((space, index) => space.type === 'property' ? [index] : []).sort((a, b) => a - b)
    expect(Object.keys(PROPERTY_RENT).map(Number).sort((a, b) => a - b)).toEqual(streetIndices)
    expect(streetIndices).toHaveLength(22)
    expect(Object.values(PROPERTY_RENT).every((rents) => rents.length === 6)).toBe(true)
  })

  it.each(
    Object.entries(PROPERTY_RENT).flatMap(([index, rents]) =>
      rents.map((rent, level) => ({ index: Number(index), level, rent, development: level === 5 ? 'hotel' as const : level as 0 | 1 | 2 | 3 | 4 })),
    ),
  )('charges the table rent for board index $index at development level $level', ({ index, rent, development }) => {
    const buildings = development === 0 ? {} : { [index]: development }
    expect(calculateRent(index, { [index]: 0 }, 7, [], buildings)).toBe(rent)
  })

  it.each([
    ['brown', 50], ['lightBlue', 50], ['pink', 100], ['orange', 100],
    ['red', 150], ['yellow', 150], ['green', 200], ['darkBlue', 200],
  ] as const)('uses the classic house cost for the %s group', (group, cost) => {
    expect(HOUSE_COST_BY_GROUP[group]).toBe(cost)
  })

  it('applies the new house rent immediately while preserving undeveloped, railroad and utility rent rules', () => {
    const baltic = idx('Baltic Avenue')
    const mediterranean = idx('Mediterranean Avenue')
    const reading = idx('Reading Railroad')
    const electric = idx('Electric Company')
    const owners = { [baltic]: 0, [mediterranean]: 0, [reading]: 0, [electric]: 0 }
    const before = setup(owners, { phase: 'roll' })
    const after = buildHouse(before, baltic)

    expect(calculateRent(baltic, after.owners, 7, after.mortgaged, after.buildings)).toBe(PROPERTY_RENT[baltic][1])
    expect(calculateRent(mediterranean, after.owners, 7, after.mortgaged, after.buildings)).toBe(PROPERTY_RENT[mediterranean][0] * 2)
    expect(calculateRent(reading, after.owners, 7, after.mortgaged, after.buildings)).toBe(25)
    expect(calculateRent(electric, after.owners, 7, after.mortgaged, after.buildings)).toBe(28)
  })

  it('does not double developed-property rent when the owner holds the complete colour group', () => {
    const baltic = idx('Baltic Avenue')
    const mediterranean = idx('Mediterranean Avenue')
    const owners = { [baltic]: 0, [mediterranean]: 0 }
    expect(calculateRent(baltic, owners, 7, [], { [baltic]: 1 })).toBe(20)
    expect(calculateRent(mediterranean, owners, 7, [], { [mediterranean]: 'hotel' })).toBe(250)
  })

  it('does not double undeveloped rent for an incomplete colour group', () => {
    const baltic = idx('Baltic Avenue')
    expect(calculateRent(baltic, { [baltic]: 0, [idx('Mediterranean Avenue')]: 1 }, 7)).toBe(4)
  })

  it('does not double developed rent when a complete group contains a mortgaged neighbour', () => {
    const baltic = idx('Baltic Avenue')
    const mediterranean = idx('Mediterranean Avenue')
    const owners = { [baltic]: 0, [mediterranean]: 0 }
    expect(calculateRent(mediterranean, owners, 7, [baltic])).toBe(4)
    expect(calculateRent(mediterranean, owners, 7, [baltic], { [mediterranean]: 1 })).toBe(10)
  })

  it('charges no rent for a developed property while it is mortgaged', () => {
    const baltic = idx('Baltic Avenue')
    expect(calculateRent(baltic, { [baltic]: 0 }, 7, [baltic], { [baltic]: 4 })).toBe(0)
  })

  it('returns zero for invalid board indexes and unowned streets', () => {
    expect(calculateRent(-1, {}, 7)).toBe(0)
    expect(calculateRent(SPACES.length, {}, 7)).toBe(0)
    expect(calculateRent(idx('Boardwalk'), {}, 7)).toBe(0)
  })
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

  it('charges no rent on a mortgaged property but still counts it toward a colour group', () => {
    const baltic = idx('Baltic Avenue')
    const mediterranean = idx('Mediterranean Avenue')
    const owners = { [baltic]: 0, [mediterranean]: 0 }
    expect(calculateRent(baltic, owners, 7, [baltic])).toBe(0)
    expect(calculateRent(mediterranean, owners, 7, [baltic])).toBe(4)
    expect(calculateRent(mediterranean, owners, 7)).toBe(4)
  })

  it('includes mortgaged railroads in the owner count but charges no rent on the mortgaged railroad', () => {
    const railroads = SPACES.map((space, index) => space.type === 'railroad' ? index : -1).filter((index) => index >= 0)
    const owners = Object.fromEntries(railroads.slice(0, 2).map((index) => [index, 0]))
    expect(calculateRent(railroads[0], owners, 5, [railroads[0]])).toBe(0)
    expect(calculateRent(railroads[1], owners, 5, [railroads[0]])).toBe(50)
  })

  it('includes mortgaged utilities in the owner count but charges no rent on the mortgaged utility', () => {
    const electric = idx('Electric Company')
    const water = idx('Water Works')
    const owners = { [electric]: 0, [water]: 0 }
    expect(calculateRent(electric, owners, 9, [electric])).toBe(0)
    expect(calculateRent(water, owners, 9, [electric])).toBe(90)
  })
})

describe('mortgaging', () => {
  it('credits the owner with half the purchase price and records the mortgaged space', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 })
    const mortgaged = mortgageProperty(state, index)
    expect(mortgaged.players[0].cash).toBe(1530)
    expect(mortgaged.players[1].cash).toBe(1500)
    expect(mortgaged.mortgaged).toEqual([index])
    expect(mortgaged.owners[index]).toBe(0)
  })

  it.each([-1, SPACES.length, idx('GO'), idx('Income Tax')])('does not mortgage invalid or non-purchasable space %i', (index) => {
    const state = setup()
    expect(mortgageProperty(state, index)).toBe(state)
  })

  it('does not mortgage an unowned space or mortgage the same space twice', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 })
    const once = mortgageProperty(state, index)
    expect(mortgageProperty(once, index)).toBe(once)
    expect(mortgageProperty(setup(), index)).toEqual(setup())
  })

  it('does not mortgage property owned by a bankrupt player', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, { players: createGame(['Ann', 'Bob']).players.map((p) => p.id === 0 ? { ...p, bankrupt: true } : p) })
    expect(mortgageProperty(state, index)).toBe(state)
  })

  it.each(['roll', 'endTurn'] as const)('allows only the active player to mortgage during %s', (phase) => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0, [idx('Oriental Avenue')]: 1 }, { phase })
    expect(mortgageProperty(state, index).mortgaged).toEqual([index])
    expect(mortgageProperty(state, idx('Oriental Avenue'))).toBe(state)
  })

  it('rejects mortgages outside the permitted phases', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, { phase: 'decision' })
    expect(mortgageProperty(state, index)).toBe(state)
  })

  it('allows only the debtor to mortgage during debt resolution, then pay and resume the interrupted turn', () => {
    const index = idx('Baltic Avenue')
    const base = setup({ [index]: 0, [idx('Oriental Avenue')]: 1 }, {
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
      debtResumePhase: 'endTurn',
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, cash: 0 } : player,
      ),
    })
    expect(mortgageProperty(base, idx('Oriental Avenue'))).toBe(base)
    const funded = mortgageProperty(base, index)
    expect(funded.players[0].cash).toBe(30)
    expect(funded.debt).toEqual(base.debt)
    expect(funded.phase).toBe('debt')
    expect(canPayDebt(funded)).toBe(true)
    const paid = payDebt(funded)
    expect(paid.debt).toBeNull()
    expect(paid.players[0].cash).toBe(5)
    expect(paid.players[1].cash).toBe(1525)
    expect(paid.phase).toBe('endTurn')
    expect(paid.current).toBe(1)
  })
})

describe('mortgage regression coverage', () => {
  it.each(['Reading Railroad', 'Electric Company'])('pays half the price when mortgaging %s', (name) => {
    const index = idx(name)
    const state = setup({ [index]: 0 })
    const result = mortgageProperty(state, index)
    const space = SPACES[index]
    if (!('price' in space)) throw new Error('Expected purchasable space')
    expect(result.players[0].cash).toBe(1500 + space.price / 2)
    expect(result.players[1].cash).toBe(1500)
    expect(result.owners[index]).toBe(0)
    expect(result.mortgaged).toContain(index)
  })

  it.each(['decision', 'jail', 'gameOver'] as const)('rejects mortgages during the %s phase', (phase) => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 0 }, { phase })
    expect(mortgageProperty(state, index)).toBe(state)
  })

  it('rejects a mortgage when the owned property belongs to someone other than the acting player', () => {
    const index = idx('Baltic Avenue')
    const state = setup({ [index]: 1 })
    expect(mortgageProperty(state, index)).toBe(state)
    expect(state.players[0].cash).toBe(1500)
    expect(state.players[1].cash).toBe(1500)
  })

  it('rejects invalid debt states and creditors during debt-phase mortgaging', () => {
    const index = idx('Baltic Avenue')
    const base = setup({ [index]: 0 }, {
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
    })
    const invalidStates: GameState[] = [
      { ...base, debt: null },
      { ...base, debt: { ...base.debt!, amount: 0 } },
      { ...base, debt: { ...base.debt!, amount: -1 } },
      { ...base, debt: { ...base.debt!, amount: Number.NaN } },
      { ...base, debt: { ...base.debt!, creditorId: 0 } },
      {
        ...base,
        players: base.players.map((player) => player.id === 1 ? { ...player, bankrupt: true } : player),
      },
    ]
    for (const invalid of invalidStates) {
      expect(mortgageProperty(invalid, index)).toBe(invalid)
    }
  })

  it('keeps the mortgaged title and proceeds separate from the other players cash', () => {
    const index = idx('Boardwalk')
    const state = setup({ [index]: 0 })
    const result = mortgageProperty(state, index)
    expect(result.players.map((player) => player.cash)).toEqual([1700, 1500])
    expect(result.owners).toEqual(state.owners)
    expect(result.mortgaged).toEqual([index])
    expect(result.phase).toBe(state.phase)
  })

  it('does not charge rent when a player lands on a mortgaged property', () => {
    const baltic = idx('Baltic Avenue')
    const state = setup({ [baltic]: 1 }, { mortgaged: [baltic] }, 1)
    const landed = rollAndMove(state, [1, 1])
    expect(landed.players[0].position).toBe(baltic)
    expect(landed.players[0].cash).toBe(1500)
    expect(landed.players[1].cash).toBe(1500)
    expect(landed.message).toContain('no rent is due')
    expect(landed.phase).toBe('roll')
  })

  it('retains a mortgaged property in its colour group when calculating rent on its unmortgaged neighbour', () => {
    const baltic = idx('Baltic Avenue')
    const mediterranean = idx('Mediterranean Avenue')
    const owners = { [baltic]: 1, [mediterranean]: 1 }
    expect(calculateRent(baltic, owners, 7, [baltic])).toBe(0)
    expect(calculateRent(mediterranean, owners, 7, [baltic])).toBe(4)
  })

  it('retains mortgaged railroads in the railroad ownership count', () => {
    const railroads = SPACES.map((space, index) => space.type === 'railroad' ? index : -1).filter((index) => index >= 0)
    const owners = Object.fromEntries(railroads.slice(0, 3).map((index) => [index, 0]))
    expect(calculateRent(railroads[1], owners, 7, [railroads[1]])).toBe(0)
    expect(calculateRent(railroads[2], owners, 7, [railroads[1]])).toBe(100)
  })

  it('retains mortgaged utilities in the utility ownership count', () => {
    const electric = idx('Electric Company')
    const water = idx('Water Works')
    const owners = { [electric]: 0, [water]: 0 }
    expect(calculateRent(electric, owners, 8, [electric])).toBe(0)
    expect(calculateRent(water, owners, 8, [electric])).toBe(80)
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

describe('all board spaces', () => {
  const ownedSpaces = SPACES.reduce<Record<number, number>>((owners, space, index) => {
    if (space.type === 'property' || space.type === 'railroad' || space.type === 'utility') {
      owners[index] = 0
    }
    return owners
  }, {})

  it.each(SPACES.map((space, index) => ({ name: space.name, index, space })))(
    'resolves landing on $name at board index $index',
    ({ index, space }) => {
      const start = (index - 3 + SPACES.length) % SPACES.length
      const salary = start + 3 >= SPACES.length ? 200 : 0
      const tax = space.type === 'tax' ? space.amount : 0
      const expectedPosition =
        space.type === 'corner' && space.kind === 'goToJail' ? JAIL_POSITION : index
      const state = rollAndMove(setup(ownedSpaces, {}, start), [1, 2])

      expect(state.players[0].position).toBe(expectedPosition)
      expect(state.players[0].cash).toBe(1500 + salary - tax)
      expect(state.players[0].inJail).toBe(
        space.type === 'corner' && space.kind === 'goToJail',
      )
      expect(state.debt).toBeNull()
      expect(state.phase).toBe('endTurn')
    },
  )
})

describe('shared payment handling', () => {
  it('pays a player creditor and records only the unpaid remainder', () => {
    const base = setup({}, {
      players: createGame(['Ann', 'Bob']).players.map((p) => p.id === 0 ? { ...p, cash: 12 } : p),
    })
    const s = chargePayment(base, 0, 1, 20, 'rent')
    expect(s.players.map((p) => p.cash)).toEqual([0, 1512])
    expect(s.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 8 })
    expect(s.phase).toBe('debt')
  })

  it('does not allow another charge while a debt is outstanding', () => {
    const base = setup()
    const debt = chargePayment({ ...base, players: base.players.map((p) => p.id === 0 ? { ...p, cash: 5 } : p) }, 0, null, 10)
    expect(chargePayment(debt, 0, null, 5)).toBe(debt)
    expect(debt.players[0].cash).toBe(0)
    expect(debt.players[0].cash).toBeGreaterThanOrEqual(0)
  })
})

describe('debt resolution', () => {
  it('requires the debtor to have enough cash and resumes the saved turn phase', () => {
    const base = setup({}, {}, 1)
    const indebted = rollAndMove({
      ...base,
      players: base.players.map((p) => p.id === 0 ? { ...p, cash: 50 } : p),
    }, [1, 2])
    expect(indebted.phase).toBe('debt')
    expect(indebted.debtResumePhase).toBe('endTurn')
    expect(canPayDebt(indebted)).toBe(false)
    expect(payDebt(indebted)).toBe(indebted)
    expect(rollAndMove(indebted, [1, 1])).toBe(indebted)
    expect(endTurn(indebted)).toBe(indebted)
    const funded = {
      ...indebted,
      players: indebted.players.map((p) => p.id === 0 ? { ...p, cash: 150 } : p),
    }
    expect(canPayDebt(funded)).toBe(true)
    const paid = payDebt(funded)
    expect(paid.debt).toBeNull()
    expect(paid.players[0].cash).toBe(0)
    expect(paid.phase).toBe('endTurn')
    expect(endTurn(paid).current).toBe(1)
  })

  it('resumes the doubles re-roll after a rent debt is paid', () => {
    const base = setup({ 3: 1 }, {}, 1)
    const indebted = rollAndMove({
      ...base,
      players: base.players.map((p) => p.id === 0 ? { ...p, cash: 1 } : p),
    }, [1, 1])
    expect(indebted.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 3 })
    expect(indebted.debtResumePhase).toBe('roll')
    const funded = { ...indebted, players: indebted.players.map((p) => p.id === 0 ? { ...p, cash: 3 } : p) }
    const paid = payDebt(funded)
    expect(paid.phase).toBe('roll')
    expect(paid.current).toBe(0)
    expect(paid.debt).toBeNull()
  })

  it('releases and moves a player after an unaffordable forced bail is paid', () => {
    const base = setup()
    const jailState = {
      ...base,
      current: 1,
      phase: 'jail' as const,
      players: base.players.map((p) =>
        p.id === 1 ? { ...p, position: JAIL_POSITION, inJail: true, jailAttempts: 2, cash: 20 } : p,
      ),
    }
    const indebted = rollForDoubles(jailState, [1, 2])
    const funded = { ...indebted, players: indebted.players.map((p) => p.id === 1 ? { ...p, cash: 30 } : p) }
    const paid = payDebt(funded)
    expect(paid.debt).toBeNull()
    expect(paid.players[1].inJail).toBe(false)
    expect(paid.players[1].jailAttempts).toBe(0)
    expect(paid.players[1].position).toBe(JAIL_POSITION + 3)
    expect(paid.phase).toBe('auction')
    expect(paid.auction?.propertyIndex).toBe(JAIL_POSITION + 3)
  })

  it('processes queued payments before resuming the interrupted phase', () => {
    const base = setup()
    const indebted = chargePayment(
      { ...base, players: base.players.map((p) => p.id === 0 ? { ...p, cash: 0 } : p) },
      0,
      null,
      10,
    )
    const queued = {
      ...indebted,
      debtResumePhase: 'endTurn' as const,
      pendingPayments: [{ debtorId: 1, creditorId: 0, amount: 25 }],
      players: indebted.players.map((p) => p.id === 0 ? { ...p, cash: 10 } : p),
    }
    const paid = payDebt(queued)
    expect(paid.debt).toBeNull()
    expect(paid.players.map((p) => p.cash)).toEqual([25, 1475])
    expect(paid.phase).toBe('endTurn')
    expect(paid.pendingPayments).toEqual([])
  })
})

describe('bankruptcy to the bank', () => {
  it('liquidates every debtor building at half construction cost and returns tokens to the bank', () => {
    const base = setup({ 1: 0, 3: 0, 6: 0 }, {
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 100 },
      buildings: { 1: 2, 3: 'hotel', 6: 1 },
    })
    const bankrupt = declareBankruptcy(base)

    // Brown: two houses + one hotel at $25 each; light blue: one house at $25.
    expect(bankrupt.players[0]).toMatchObject({ bankrupt: true, cash: 0 })
    expect(bankrupt.buildings).toEqual({})
    expect(availableHouseSupply(bankrupt)).toBe(MAX_HOUSES)
    expect(availableHotelSupply(bankrupt)).toBe(MAX_HOTELS)
    expect(bankrupt.owners).toEqual({})
    expect(bankrupt.bankruptcySummary?.buildingProceeds).toBe(100)
    expect(bankrupt.players[1].cash).toBe(1500)
  })
  it('pays building liquidation proceeds to a player creditor without transferring buildings', () => {
    const base = setup({ 1: 0, 3: 0 }, {
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0
        ? { ...player, cash: 275 }
        : { ...player, cash: 900 }),
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 125 },
      buildings: { 1: 2, 3: 'hotel' },
    })
    const bankrupt = declareBankruptcy(base)

    expect(bankrupt.players[1].cash).toBe(1250)
    expect(bankrupt.players[0].cash).toBe(0)
    expect(bankrupt.owners).toEqual({ 1: 1, 3: 1 })
    expect(bankrupt.buildings).toEqual({})
    expect(availableHouseSupply(bankrupt)).toBe(MAX_HOUSES)
    expect(availableHotelSupply(bankrupt)).toBe(MAX_HOTELS)
    expect(bankrupt.bankruptcySummary).toMatchObject({
      cash: 275,
      buildingProceeds: 75,
    })
  })

  it('preserves buildings owned by other players during liquidation', () => {
    const base = setup({ 1: 0, 3: 0, 6: 1 }, {
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      buildings: { 1: 2, 3: 'hotel', 6: 1 },
    })
    const bankrupt = declareBankruptcy(base)

    expect(bankrupt.buildings).toEqual({ 6: 1 })
    expect(availableHouseSupply(bankrupt)).toBe(MAX_HOUSES - 1)
    expect(availableHotelSupply(bankrupt)).toBe(MAX_HOTELS)
    expect(bankrupt.owners).toEqual({ 1: 1, 3: 1, 6: 1 })
  })

  it('releases properties, returns held Jail cards, and removes the player from play', () => {
    const base = setup({ 1: 0, 3: 0, 5: 1, 12: 0 })
    const indebted = chargePayment({
      ...base,
      players: base.players.map((player) =>
        player.id === 0 ? { ...player, cash: 0, jailFreeCards: ['chance', 'communityChest'] } : player,
      ),
    }, 0, null, 100)
    const bankrupt = declareBankruptcy(indebted)

    expect(bankrupt.players[0]).toMatchObject({
      bankrupt: true,
      cash: 0,
      position: -1,
      inJail: false,
      jailAttempts: 0,
      jailFreeCards: [],
    })
    expect(bankrupt.owners).toEqual({ 5: 1 })
    expect(bankrupt.decks.chance.discard).toContain(
      CARDS.chance.findIndex((card) => card.effect.type === 'jailFree'),
    )
    expect(bankrupt.decks.communityChest.discard).toContain(
      CARDS.communityChest.findIndex((card) => card.effect.type === 'jailFree'),
    )
    expect(bankrupt.debt).toBeNull()
    expect(bankrupt.phase).toBe('gameOver')
    expect(bankrupt.winnerId).toBe(1)
    expect(bankrupt.bankruptcySummary?.debtorName).toBe('Ann')
  })

  it('transfers remaining cash, every property, and held Jail cards to the player creditor', () => {
    const base = setup({ 1: 0, 3: 0, 5: 0, 12: 0 }, {
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0
        ? { ...player, cash: 275, jailFreeCards: ['chance', 'communityChest'] }
        : { ...player, cash: 900 }),
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 125 },
    })
    const bankrupt = declareBankruptcy(base)

    expect(bankrupt.players[0]).toMatchObject({
      bankrupt: true,
      cash: 0,
      position: -1,
      jailFreeCards: [],
    })
    expect(bankrupt.players[1]).toMatchObject({
      cash: 1175,
      jailFreeCards: ['chance', 'communityChest'],
    })
    expect(bankrupt.owners).toEqual({ 1: 1, 3: 1, 5: 1, 12: 1 })
    expect(bankrupt.decks).toEqual(base.decks)
    expect(bankrupt.bankruptcySummary).toEqual({
      debtorName: 'Ann',
      creditorName: 'Bob',
      cash: 275,
      buildingProceeds: 0,
      properties: ['Mediterranean Avenue', 'Baltic Avenue', 'Reading Railroad', 'Electric Company'],
      jailFreeCards: ['chance', 'communityChest'],
    })
    expect(bankrupt.debt).toBeNull()
    expect(bankrupt.pendingPayments).toEqual([])
    expect(bankrupt.phase).toBe('gameOver')
    expect(bankrupt.winnerId).toBe(1)
    expect(bankrupt.bankruptcySummary).toMatchObject({ debtorName: 'Ann', creditorName: 'Bob' })
  })

  it('keeps winnerId unset until bankruptcy leaves exactly one survivor', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const first = declareBankruptcy({
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 10 },
    })

    expect(first.players.filter((player) => !player.bankrupt)).toHaveLength(2)
    expect(first.phase).toBe('endTurn')
    expect(first.winnerId).toBeNull()

    const final = declareBankruptcy({
      ...first,
      phase: 'debt',
      debt: { debtorId: 2, creditorId: 0, amount: 10 },
    })

    expect(final.players.filter((player) => !player.bankrupt)).toHaveLength(1)
    expect(final.phase).toBe('gameOver')
    expect(final.winnerId).toBe(0)
    expect(final.current).toBe(final.players.findIndex((player) => player.id === 0))
    expect(final.debt).toBeNull()
    expect(final.pendingPayments).toEqual([])
    expect(final.debtResumePhase).toBeNull()
    expect(final.debtContinuation).toBeNull()
  })

  it('eliminates the debtor from turn order and resumes with the creditor next', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const indebted = {
      ...base,
      phase: 'debt' as const,
      debt: { debtorId: 0, creditorId: 1, amount: 50 },
    }
    const bankrupt = declareBankruptcy(indebted)

    expect(bankrupt.players[0]).toMatchObject({ bankrupt: true, position: -1 })
    expect(endTurn(bankrupt).current).toBe(1)
    expect(endTurn(bankrupt).players[1].bankrupt).toBe(false)
  })

  it('lets a creditor complete a colour group through bankruptcy and immediately charge double rent', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const mediterranean = idx('Mediterranean Avenue')
    const baltic = idx('Baltic Avenue')
    const indebted = {
      ...base,
      current: 0,
      phase: 'debt' as const,
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [mediterranean]: 0, [baltic]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 0 }
        : player.id === 2 ? { ...player, position: 1 } : player),
    }
    const bankrupt = declareBankruptcy(indebted)

    expect(bankrupt.owners).toEqual({ [mediterranean]: 1, [baltic]: 1 })
    expect(calculateRent(baltic, bankrupt.owners, 2)).toBe(8)

    const bobTurn = endTurn(bankrupt)
    const caraTurn = endTurn({ ...bobTurn, phase: 'endTurn' as const })
    expect(caraTurn.current).toBe(2)
    const landed = rollAndMove(caraTurn, [1, 1])
    expect(landed.players[2].cash).toBe(1492)
    expect(landed.players[1].cash).toBe(1508)
    expect(landed.message).toContain('Bob $8 rent')
  })

  it('does not allow bankruptcy when the debtor is their own creditor', () => {
    const indebted = chargePayment(
      { ...setup(), players: setup().players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player) },
      0,
      1,
      10,
    )
    const invalidDebt = { ...indebted, debt: { ...indebted.debt!, creditorId: 0 } }
    expect(declareBankruptcy(invalidDebt)).toBe(invalidDebt)
  })

  it('skips bankrupt players when selecting the next turn', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state = {
      ...base,
      phase: 'endTurn' as const,
      players: base.players.map((player) =>
        player.id === 1 || player.id === 2 ? { ...player, bankrupt: true } : player,
      ),
    }
    const next = endTurn(state)
    expect(next.current).toBe(3)
    expect(next.players[next.current].bankrupt).toBe(false)
    expect(next.phase).toBe('roll')
  })

  it('ends the game when only one non-bankrupt player remains', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state = {
      ...base,
      phase: 'endTurn' as const,
      current: 0,
      players: base.players.map((player) => player.id === 0 ? player : { ...player, bankrupt: true }),
    }
    const next = endTurn(state)
    expect(next.current).toBe(0)
    expect(next.phase).toBe('gameOver')
    expect(next.winnerId).toBe(0)
    expect(next.message).toContain('Ann wins')
  })
})

describe('paying rent', () => {
  it('moves rent from the lander to the owner', () => {
    const s = rollAndMove({ ...setup({ 3: 1 }) }, [2, 1]) // Baltic owned by Bob, rent 4
    expect(s.players[0].cash).toBe(1496)
    expect(s.players[1].cash).toBe(1504)
    expect(s.message).toContain('Ann pays Bob $4 rent.')
    expect(s.phase).toBe('endTurn')
  })
  it('does not charge the owner landing on their own property', () => {
    const s = rollAndMove(setup({ 3: 0 }), [2, 1])
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('endTurn')
  })
  it.each([
    ['Income Tax', 1, [1, 2], INCOME_TAX_AMOUNT],
    ['Luxury Tax', 35, [1, 2], LUXURY_TAX_AMOUNT],
  ] as const)('charges the correct amount on %s', (_name, start, dice, amount) => {
    const s = rollAndMove(setup({}, {}, start), dice)
    expect(s.players[0].position).toBe(idx(_name))
    expect(s.players[0].cash).toBe(1500 - amount)
    expect(s.debt).toBeNull()
    expect(s.phase).toBe('endTurn')
  })

  it('records unpaid tax as a bank debt without making cash negative', () => {
    const base = setup({}, {}, 1)
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], cash: 50 }, base.players[1]] }, [1, 2])
    expect(s.players[0].cash).toBe(0)
    expect(s.debt).toEqual({ debtorId: 0, creditorId: null, amount: 150 })
    expect(s.phase).toBe('debt')
  })

  it('transfers partial payments and records the remaining debt without rent wording', () => {
    const base = setup()
    const state = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 3 } : player),
    }
    const transferred = transferMoney(state, 0, 1, 10)
    expect(transferred.players.map((player) => player.cash)).toEqual([0, 1503])
    expect(transferred.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 7 })
    expect(transferred.phase).toBe('debt')
    expect(rollAndMove(transferred, [1, 1])).toBe(transferred)
    expect(transferred.message).toBe('Ann owes Bob $10 but could pay only $3 ($7 unpaid).')
  })
  it('records unpaid rent instead of going negative', () => {
    const base = setup({ 3: 1 })
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], cash: 1 }, base.players[1]] }, [2, 1])
    expect(s.players[0].cash).toBe(0)
    expect(s.players[1].cash).toBe(1501)
    expect(s.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 3 })
    expect(s.phase).toBe('debt')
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
    let auction = pass(s)
    auction = dropOutOfAuction(auction, 0)
    auction = dropOutOfAuction(auction, 1)
    expect(endTurn(auction).current).toBe(1)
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
    expect(s.dice).toEqual([3, 3])
    expect(s.phase).toBe('decision')
    let after = pass(s)
    after = dropOutOfAuction(after, 0)
    after = dropOutOfAuction(after, 1)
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
  it('keeps the doubles re-roll after paying Income Tax', () => {
    const s = rollAndMove(setup(), [2, 2]) // GO -> Income Tax
    expect(s.players[0].position).toBe(idx('Income Tax'))
    expect(s.players[0].cash).toBe(1500 - INCOME_TAX_AMOUNT)
    expect(s.debt).toBeNull()
    expect(s.doublesCount).toBe(1)
    expect(s.current).toBe(0)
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
    s = dropOutOfAuction(s, 0)
    s = dropOutOfAuction(s, 1)
    expect(s.phase).toBe('roll')
    s = rollAndMove(s, [3, 3])
    expect(s.players[0].position).toBe(JAIL_POSITION)
    expect(s.players[0].inJail).toBe(true)
    expect(s.players[0].cash).toBe(1500)
    expect(s.dice).toEqual([3, 3])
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
  it('treats Just Visiting as an ordinary corner with no cash or jail effect', () => {
    const s = rollAndMove(setup({}, {}, 8), [1, 1])
    expect(s.players[0].position).toBe(JAIL_POSITION)
    expect(s.players[0].inJail).toBe(false)
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('roll')
  })
  it('treats Free Parking as a no-op and awards no jackpot', () => {
    const s = rollAndMove(setup({}, {}, 18), [1, 1])
    expect(s.players[0].position).toBe(idx('Free Parking'))
    expect(s.players[0].cash).toBe(1500)
    expect(s.players[0].inJail).toBe(false)
    expect(s.phase).toBe('roll')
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

describe('Jail rules', () => {
  /** Bob (player 1) starts his turn in Jail; Ann owns whatever `owners` says. */
  function jailed(owners: Record<number, number> = {}, bobPatch: Partial<GameState['players'][number]> = {}) {
    const base = setup(owners)
    return {
      ...base,
      current: 1,
      phase: 'jail' as const,
      players: base.players.map((p) =>
        p.id === 1 ? { ...p, position: JAIL_POSITION, inJail: true, ...bobPatch } : p,
      ),
    }
  }

  it('starts the next player in the Jail phase after Go To Jail', () => {
    let s = endTurn(rollAndMove(setup({}, {}, 26), [2, 2])) // Ann goes to Jail
    expect(s.current).toBe(1)
    s = endTurn(rollAndMove(s, [1, 3])) // Bob moves on; back to jailed Ann
    expect(s.current).toBe(0)
    expect(s.phase).toBe('jail')
  })
  it('does not let the ordinary roll bypass Jail', () => {
    const s = jailed()
    expect(rollAndMove(s, [1, 2])).toBe(s)
    expect(s.players[1].position).toBe(JAIL_POSITION)
  })
  it('paying bail releases the player and allows a normal roll', () => {
    const s = payBail(jailed())
    expect(s.players[1].cash).toBe(1500 - JAIL_BAIL)
    expect(s.players[1].inJail).toBe(false)
    expect(s.phase).toBe('roll')
    const moved = rollAndMove(s, [1, 2])
    expect(moved.players[1].position).toBe(JAIL_POSITION + 3)
  })
  it('paying bail then rolling doubles grants the usual extra roll', () => {
    const s = rollAndMove(payBail(jailed()), [1, 1])
    expect(s.doublesCount).toBe(1)
    expect(s.phase === 'roll' || s.phase === 'decision').toBe(true)
  })
  it('refuses bail the player cannot afford', () => {
    const s = jailed({}, { cash: 49 })
    expect(canPayBail(s)).toBe(false)
    expect(payBail(s)).toBe(s)
  })
  it('doubles release the player and move by the total without an extra roll', () => {
    const s = rollForDoubles(jailed({}, { jailAttempts: 1 }), [2, 2]) // 10 -> 14 Virginia Avenue
    expect(s.players[1].position).toBe(JAIL_POSITION + 4)
    expect(s.dice).toEqual([2, 2])
    expect(s.players[1].inJail).toBe(false)
    expect(s.players[1].jailAttempts).toBe(0)
    expect(s.players[1].cash).toBe(1500)
    expect(s.phase).toBe('decision')
    expect(buy(s).phase).toBe('endTurn') // no doubles re-roll
  })
  it('doubles on a quiet space end the turn instead of rolling again', () => {
    const s = rollForDoubles(jailed({ [idx('Electric Company')]: 0 }), [1, 1]) // pays rent
    expect(s.doublesCount).toBe(0)
    expect(s.phase).toBe('endTurn')
  })
  it('a failed first or second attempt ends the turn without movement or salary', () => {
    let s = rollForDoubles(jailed(), [1, 2])
    expect(s.phase).toBe('endTurn')
    expect(s.players[1].position).toBe(JAIL_POSITION)
    expect(s.players[1].inJail).toBe(true)
    expect(s.players[1].jailAttempts).toBe(1)
    expect(s.players[1].cash).toBe(1500)
    expect(s.dice).toEqual([1, 2])
    s = rollForDoubles({ ...endTurn(endTurn(s)), current: 1, phase: 'jail' }, [3, 4])
    expect(s.players[1].jailAttempts).toBe(2)
    expect(s.players[1].position).toBe(JAIL_POSITION)
    expect(s.players[1].cash).toBe(1500)
    expect(s.phase).toBe('endTurn')
  })
  it('a failed attempt neither buys property nor charges rent', () => {
    const s = rollForDoubles(jailed({ [JAIL_POSITION + 3]: 0 }), [1, 2])
    expect(s.players[0].cash).toBe(1500)
    expect(s.players[1].cash).toBe(1500)
    expect(s.owners[JAIL_POSITION + 3]).toBe(0)
  })
  it('a failed third attempt charges bail and moves by that roll', () => {
    const s = rollForDoubles(jailed({}, { jailAttempts: 2 }), [1, 2]) // 10 -> 13 States Avenue
    expect(s.players[1].cash).toBe(1500 - JAIL_BAIL)
    expect(s.players[1].position).toBe(JAIL_POSITION + 3)
    expect(s.players[1].inJail).toBe(false)
    expect(s.players[1].jailAttempts).toBe(0)
    expect(s.phase).toBe('decision')
  })
  it('a third failure with insufficient cash creates a bail debt and pauses before movement', () => {
    const s = rollForDoubles(jailed({}, { cash: 20, jailAttempts: 2 }), [1, 2])
    expect(s.players[1].cash).toBe(0)
    expect(s.debt).toEqual({ debtorId: 1, creditorId: null, amount: JAIL_BAIL - 20 })
    expect(s.phase).toBe('debt')
    expect(s.players[1].position).toBe(JAIL_POSITION)
    expect(s.players[1].inJail).toBe(true)
  })
  it('a third failure pays rent on an owned landing space after the bail', () => {
    const states = idx('States Avenue')
    const s = rollForDoubles(jailed({ [states]: 0 }, { jailAttempts: 2 }), [1, 2])
    const rent = calculateRent(states, { [states]: 0 }, 3)
    expect(s.players[1].cash).toBe(1500 - JAIL_BAIL - rent)
    expect(s.players[0].cash).toBe(1500 + rent)
    expect(s.phase).toBe('endTurn')
  })
  it('a third failure landing on a property can be bought', () => {
    const s = buy(rollForDoubles(jailed({}, { jailAttempts: 2 }), [1, 2]))
    expect(s.owners[JAIL_POSITION + 3]).toBe(1)
    expect(s.players[1].cash).toBe(1500 - JAIL_BAIL - 140)
  })
  it('ignores Jail actions outside the Jail phase and validates dice', () => {
    const s = setup()
    expect(rollForDoubles(s, [1, 1])).toBe(s)
    expect(payBail(s)).toBe(s)
    expect(() => rollForDoubles(jailed(), [0, 7])).toThrow(RangeError)
  })
  it('resets the attempt counter when a player is sent back to Jail', () => {
    const s = rollAndMove({ ...setup({}, {}, 26) }, [2, 2])
    expect(s.players[0].jailAttempts).toBe(0)
  })
})


describe('multi-player payment order', () => {
  it('returns solvent players after the active player in circular turn order', () => {
    const players = createGame(['Ann', 'Bob', 'Cat', 'Dan']).players
    const ordered = playersAfterActiveInTurnOrder(
      players.map((player) => player.id === 3 ? { ...player, bankrupt: true } : player),
      1,
    )

    expect(ordered.map((player) => player.id)).toEqual([2, 0])
  })

  it('excludes the active player and returns no payers when all opponents are bankrupt', () => {
    const players = createGame(['Ann', 'Bob', 'Cat']).players
    const ordered = playersAfterActiveInTurnOrder(
      players.map((player) => player.id !== 1 ? { ...player, bankrupt: true } : player),
      1,
    )

    expect(ordered).toEqual([])
    expect(playersAfterActiveInTurnOrder(players, -1)).toEqual([])
  })
})


describe('card movement events', () => {
  it('records a negative step count for Go back 3 spaces', () => {
    const game = createGame(['Ann', 'Bob'])
    const positioned = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 4 } : player),
      decks: { ...game.decks, chance: { draw: [8], discard: [] } },
    }
    const moved = rollAndMove(positioned, [1, 2])
    const movements = (moved.events ?? []).filter((event) => event.type === 'playerMoved')
    expect(movements).toEqual(expect.arrayContaining([
      expect.objectContaining({ from: 4, to: 7, steps: 3, viaCard: false }),
      expect.objectContaining({ from: 7, to: 4, steps: -3, viaCard: true }),
    ]))
    expect(moved.players[0].position).toBe(4)
  })

  it('records a second movement event before the Jail result for a Go to Jail card', () => {
    const game = createGame(['Ann', 'Bob'])
    const positioned = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 4 } : player),
      decks: { ...game.decks, chance: { draw: [9], discard: [] } },
    }
    const moved = rollAndMove(positioned, [1, 2])
    const movement = (moved.events ?? []).filter((event) => event.type === 'playerMoved').at(-1)
    const jail = (moved.events ?? []).filter((event) => event.type === 'jail').at(-1)
    expect(movement).toEqual(expect.objectContaining({
      from: 7, to: JAIL_POSITION, steps: JAIL_POSITION - 7, viaCard: true, passedGo: false, salary: 0,
    }))
    expect(movement!.id).toBeLessThan(jail!.id)
    expect(moved.players[0].position).toBe(JAIL_POSITION)
    expect(moved.players[0].inJail).toBe(true)
  })
})

describe('pay each player card', () => {
  function payEachGame(cash = 1500) {
    const game = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    return {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 4, cash } : player),
      decks: {
        ...game.decks,
        chance: { draw: [13], discard: [] },
      },
    }
  }

  it('creates and pays one obligation per opponent in turn order', () => {
    const paid = rollAndMove(payEachGame(), [1, 2])

    expect(paid.players.map((player) => player.cash)).toEqual([1350, 1550, 1550, 1550])
    expect(paid.debt).toBeNull()
    expect(paid.pendingPayments).toEqual([])
    expect(paid.phase).toBe('endTurn')
  })

  it('stops at the first shortfall and resumes the remaining obligations without negative cash', () => {
    const indebted = rollAndMove(payEachGame(75), [1, 2])

    expect(indebted.players.map((player) => player.cash)).toEqual([0, 1550, 1525, 1500])
    expect(indebted.debt).toEqual({ debtorId: 0, creditorId: 2, amount: 25 })
    expect(indebted.pendingPayments).toEqual([{ debtorId: 0, creditorId: 3, amount: 50 }])
    expect(indebted.phase).toBe('debt')
    expect(indebted.players.every((player) => player.cash >= 0)).toBe(true)

    const funded = {
      ...indebted,
      players: indebted.players.map((player) => player.id === 0 ? { ...player, cash: 75 } : player),
    }
    const settled = payDebt(funded)

    expect(settled.players.map((player) => player.cash)).toEqual([0, 1550, 1550, 1550])
    expect(settled.debt).toBeNull()
    expect(settled.pendingPayments).toEqual([])
    expect(settled.phase).toBe('endTurn')
    expect(settled.players.every((player) => player.cash >= 0)).toBe(true)
  })
})


describe('collect from each player card', () => {
  function collectFromEachGame(cash: readonly number[] = [1500, 1500, 1500, 1500]) {
    const game = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    return {
      ...game,
      players: game.players.map((player) => ({ ...player, cash: cash[player.id] })),
      decks: {
        ...game.decks,
        communityChest: { draw: [8], discard: [] },
      },
    }
  }

  it('collects a separate payment from each opponent in circular turn order', () => {
    const collected = rollAndMove(collectFromEachGame(), [1, 1])

    expect(collected.players.map((player) => player.cash)).toEqual([1530, 1490, 1490, 1490])
    expect(collected.debt).toBeNull()
    expect(collected.pendingPayments).toEqual([])
    expect(collected.phase).toBe('roll')
  })

  it('pauses at each payer who cannot cover the amount and resumes the remaining queue', () => {
    const firstDebt = rollAndMove(collectFromEachGame([1500, 5, 0, 20]), [1, 1])

    expect(firstDebt.players.map((player) => player.cash)).toEqual([1505, 0, 0, 20])
    expect(firstDebt.debt).toEqual({ debtorId: 1, creditorId: 0, amount: 5 })
    expect(firstDebt.pendingPayments).toEqual([
      { debtorId: 2, creditorId: 0, amount: 10 },
      { debtorId: 3, creditorId: 0, amount: 10 },
    ])
    expect(firstDebt.phase).toBe('debt')
    expect(firstDebt.players.every((player) => player.cash >= 0)).toBe(true)

    const bobFunded = {
      ...firstDebt,
      players: firstDebt.players.map((player) => player.id === 1 ? { ...player, cash: 5 } : player),
    }
    const secondDebt = payDebt(bobFunded)

    expect(secondDebt.players[0].cash).toBe(1510)
    expect(secondDebt.debt).toEqual({ debtorId: 2, creditorId: 0, amount: 10 })
    expect(secondDebt.pendingPayments).toEqual([
      { debtorId: 3, creditorId: 0, amount: 10 },
    ])

    const caraFunded = {
      ...secondDebt,
      players: secondDebt.players.map((player) => player.id === 2 ? { ...player, cash: 10 } : player),
    }
    const settled = payDebt(caraFunded)

    expect(settled.players.map((player) => player.cash)).toEqual([1530, 0, 0, 10])
    expect(settled.debt).toBeNull()
    expect(settled.pendingPayments).toEqual([])
    expect(settled.phase).toBe('roll')
    expect(settled.players.every((player) => player.cash >= 0)).toBe(true)
  })
})


describe('off-turn debt resolution', () => {
  function queuedDebt() {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    return {
      ...base,
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 20 } : player),
      current: 0,
      phase: 'debt' as const,
      debt: { debtorId: 1, creditorId: 2, amount: 20 },
      debtResumePhase: 'roll' as const,
      pendingPayments: [
        { debtorId: 1, creditorId: 0, amount: 15 },
        { debtorId: 2, creditorId: 0, amount: 10 },
        { debtorId: 3, creditorId: 0, amount: 10 },
      ],
    }
  }

  it('allows a non-active debtor to pay and continues with the next obligation', () => {
    const state = queuedDebt()
    expect(canPayDebt(state)).toBe(true)

    const paid = payDebt(state)

    expect(paid.current).toBe(0)
    expect(paid.players[1].cash).toBe(0)
    expect(paid.players[2].cash).toBe(1520)
    expect(paid.debt).toEqual({ debtorId: 1, creditorId: 0, amount: 15 })
    expect(paid.pendingPayments).toEqual([
      { debtorId: 2, creditorId: 0, amount: 10 },
      { debtorId: 3, creditorId: 0, amount: 10 },
    ])
    expect(paid.phase).toBe('debt')
  })

  it('removes a bankrupt off-turn debtor from all remaining obligations and continues the queue', () => {
    const state = {
      ...queuedDebt(),
      players: queuedDebt().players.map((player) => player.id === 1 || player.id === 2 ? { ...player, cash: 0 } : player),
    }
    const bankrupt = declareBankruptcy(state)

    expect(bankrupt.current).toBe(0)
    expect(bankrupt.players[1].bankrupt).toBe(true)
    expect(bankrupt.debt).toEqual({ debtorId: 2, creditorId: 0, amount: 10 })
    expect(bankrupt.pendingPayments).toEqual([
      { debtorId: 3, creditorId: 0, amount: 10 },
    ])
    expect(bankrupt.phase).toBe('debt')
    expect(bankrupt.debtResumePhase).toBe('roll')
  })

  it('resumes the interrupted doubles turn after the final queued payment', () => {
    const base = queuedDebt()
    const state = {
      ...base,
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 20 } : player),
      debt: { debtorId: 1, creditorId: 2, amount: 20 },
      pendingPayments: [{ debtorId: 3, creditorId: 0, amount: 10 }],
      dice: [4, 4] as const,
      doublesCount: 1,
      debtResumePhase: 'roll' as const,
    }

    const afterPayment = payDebt(state)

    expect(afterPayment.current).toBe(0)
    expect(afterPayment.phase).toBe('roll')
    expect(afterPayment.dice).toEqual([4, 4])
    expect(afterPayment.doublesCount).toBe(1)
    expect(afterPayment.debt).toBeNull()
    expect(afterPayment.pendingPayments).toEqual([])

    const nextRoll = rollAndMove(afterPayment, [2, 2])
    expect(nextRoll.current).toBe(0)
    expect(nextRoll.doublesCount).toBe(2)
  })

  it('resumes the active turn after bankruptcy once the remaining queue is clear', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state = {
      ...base,
      current: 0,
      phase: 'debt' as const,
      dice: [3, 3] as const,
      doublesCount: 1,
      debtResumePhase: 'roll' as const,
      debt: { debtorId: 1, creditorId: 0, amount: 50 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }

    const afterBankruptcy = declareBankruptcy(state)

    expect(afterBankruptcy.current).toBe(0)
    expect(afterBankruptcy.phase).toBe('roll')
    expect(afterBankruptcy.dice).toEqual([3, 3])
    expect(afterBankruptcy.doublesCount).toBe(1)
    expect(afterBankruptcy.debt).toBeNull()
    expect(afterBankruptcy.debtResumePhase).toBeNull()
    expect(rollAndMove(afterBankruptcy, [2, 2]).doublesCount).toBe(2)
  })

  it('enters game over immediately when a payment-queue bankruptcy leaves one survivor', () => {
    const base = createGame(['Ann', 'Bob'])
    const state = {
      ...base,
      current: 0,
      phase: 'debt' as const,
      dice: [2, 2] as const,
      doublesCount: 1,
      debtResumePhase: 'roll' as const,
      debt: { debtorId: 1, creditorId: null, amount: 10 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      pendingPayments: [],
    }

    const finished = declareBankruptcy(state)

    expect(finished.phase).toBe('gameOver')
    expect(finished.winnerId).toBe(0)
    expect(finished.current).toBe(0)
    expect(finished.debt).toBeNull()
    expect(finished.pendingPayments).toEqual([])
    expect(finished.debtResumePhase).toBeNull()
    expect(finished.dice).toBeNull()
    expect(finished.doublesCount).toBe(0)
    expect(finished.message).toContain('Ann wins')
    expect(endTurn(finished)).toBe(finished)
    expect(rollAndMove(finished, [1, 1])).toBe(finished)
    expect(declareBankruptcy(finished)).toBe(finished)
    expect(transferMoney(finished, 0, 0, 100)).toBe(finished)
  })

  it('waits for the last queued payment before declaring the winner', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state = {
      ...base,
      current: 0,
      phase: 'debt' as const,
      debtResumePhase: 'endTurn' as const,
      debt: { debtorId: 1, creditorId: null, amount: 10 },
      players: base.players.map((player) => player.id === 1 || player.id === 2 ? { ...player, cash: 0 } : player),
      pendingPayments: [{ debtorId: 2, creditorId: 0, amount: 10 }],
    }

    const finished = declareBankruptcy(state)

    expect(finished.phase).toBe('debt')
    expect(finished.winnerId).toBeNull()
    expect(finished.debt).toEqual({ debtorId: 2, creditorId: 0, amount: 10 })
    const lastBankruptcy = declareBankruptcy(finished)
    expect(lastBankruptcy.phase).toBe('gameOver')
    expect(lastBankruptcy.winnerId).toBe(0)
    expect(lastBankruptcy.players.filter((player) => !player.bankrupt)).toHaveLength(1)
    expect(lastBankruptcy.pendingPayments).toEqual([])
  })

  it('resumes the normal end-of-turn phase when a non-doubles payment queue finishes', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state = {
      ...base,
      current: 0,
      phase: 'debt' as const,
      dice: [2, 3] as const,
      doublesCount: 0,
      debtResumePhase: 'endTurn' as const,
      debt: { debtorId: 1, creditorId: null, amount: 10 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 10 } : player),
    }

    const resumed = payDebt(state)

    expect(resumed.current).toBe(0)
    expect(resumed.phase).toBe('endTurn')
    expect(resumed.dice).toEqual([2, 3])
    expect(resumed.doublesCount).toBe(0)
    expect(endTurn(resumed).current).toBe(1)
  })

  it('removes queued claims whose creditor has been bankrupted', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state = {
      ...base,
      current: 0,
      phase: 'debt' as const,
      debt: { debtorId: 1, creditorId: null, amount: 10 },
      debtResumePhase: 'endTurn' as const,
      pendingPayments: [
        { debtorId: 2, creditorId: 1, amount: 25 },
        { debtorId: 3, creditorId: 0, amount: 10 },
      ],
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }
    const bankrupt = declareBankruptcy(state)

    expect(bankrupt.debt).toBeNull()
    expect(bankrupt.pendingPayments).toEqual([])
    expect(bankrupt.phase).toBe('endTurn')
    expect(bankrupt.players[0].cash).toBe(1510)
    expect(bankrupt.players[2].cash).toBe(1500)
  })
})


describe('multi-player debt queue', () => {
  it('lets a non-active debtor pay during another player turn without changing turn state', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      dice: [3, 3],
      doublesCount: 1,
      debtResumePhase: 'roll',
      debt: { debtorId: 1, creditorId: 2, amount: 40 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 100 } : player),
    }

    const paid = payDebt(state)

    expect(paid.players[1].cash).toBe(60)
    expect(paid.players[2].cash).toBe(1540)
    expect(paid.current).toBe(0)
    expect(paid.phase).toBe('roll')
    expect(paid.dice).toEqual([3, 3])
    expect(paid.doublesCount).toBe(1)
    expect(paid.debt).toBeNull()
  })

  it('continues queued payments in turn order after a non-active debtor pays', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debtResumePhase: 'endTurn',
      debt: { debtorId: 1, creditorId: 0, amount: 10 },
      pendingPayments: [
        { debtorId: 2, creditorId: 0, amount: 20 },
        { debtorId: 3, creditorId: 0, amount: 30 },
      ],
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 100 } : player.id === 2 ? { ...player, cash: 100 } : player.id === 3 ? { ...player, cash: 100 } : player),
    }

    const paid = payDebt(state)

    expect(paid.players.map((player) => player.cash)).toEqual([1560, 90, 80, 70])
    expect(paid.debt).toBeNull()
    expect(paid.pendingPayments).toEqual([])
    expect(paid.current).toBe(0)
    expect(paid.phase).toBe('endTurn')
  })

  it('removes a bankrupt non-active debtor and their queued payments, then resolves the remaining queue', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debtResumePhase: 'roll',
      dice: [2, 2],
      doublesCount: 1,
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      pendingPayments: [
        { debtorId: 2, creditorId: 0, amount: 25 },
        { debtorId: 3, creditorId: 1, amount: 50 },
      ],
      players: base.players.map((player) => player.id === 2 ? { ...player, cash: 100 } : player),
    }

    const bankrupt = declareBankruptcy(state)

    expect(bankrupt.players[1].bankrupt).toBe(true)
    expect(bankrupt.players[2].cash).toBe(75)
    expect(bankrupt.players[3].cash).toBe(1500)
    expect(bankrupt.pendingPayments).toEqual([])
    expect(bankrupt.debt).toBeNull()
    expect(bankrupt.current).toBe(0)
    expect(bankrupt.phase).toBe('roll')
    expect(bankrupt.dice).toEqual([2, 2])
    expect(bankrupt.doublesCount).toBe(1)
  })

  it('ends the game when multiple queued debtors are eliminated leaving one survivor', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debtResumePhase: 'endTurn',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      pendingPayments: [
        { debtorId: 2, creditorId: 0, amount: 100 },
        { debtorId: 3, creditorId: 0, amount: 100 },
      ],
    }

    const bobBankrupt = declareBankruptcy(state)
    const caraBankrupt = declareBankruptcy({
      ...bobBankrupt,
      phase: 'debt',
      debt: { debtorId: 2, creditorId: 0, amount: 100 },
    })
    const danBankrupt = declareBankruptcy({
      ...caraBankrupt,
      phase: 'debt',
      debt: { debtorId: 3, creditorId: 0, amount: 100 },
    })

    expect(danBankrupt.players.filter((player) => !player.bankrupt).map((player) => player.id)).toEqual([0])
    expect(danBankrupt.phase).toBe('gameOver')
    expect(danBankrupt.winnerId).toBe(0)
    expect(danBankrupt.debt).toBeNull()
    expect(danBankrupt.pendingPayments).toEqual([])
  })
})


describe('eliminated-player debt protection', () => {
  it('does not settle a debt to a creditor who has already gone bankrupt', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 2, amount: 40 },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 100 }
        : player.id === 2 ? { ...player, bankrupt: true, cash: 0 } : player),
    }

    expect(canPayDebt(state)).toBe(false)
    expect(payDebt(state)).toBe(state)
  })

  it('does not create new obligations involving an eliminated debtor or creditor', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const bankruptDebtor = {
      ...base,
      players: base.players.map((player) => player.id === 1 ? { ...player, bankrupt: true } : player),
    }
    const bankruptCreditor = {
      ...base,
      players: base.players.map((player) => player.id === 2 ? { ...player, bankrupt: true } : player),
    }

    expect(chargePayment(bankruptDebtor, 1, 0, 25)).toBe(bankruptDebtor)
    expect(chargePayment(bankruptCreditor, 0, 2, 25)).toBe(bankruptCreditor)
  })
})


describe('consecutive bankruptcies in payment queues', () => {
  it('eliminates successive off-turn debtors and removes every obligation involving them', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debtResumePhase: 'roll',
      dice: [4, 4],
      doublesCount: 1,
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      pendingPayments: [
        { debtorId: 2, creditorId: 1, amount: 25 },
        { debtorId: 1, creditorId: 3, amount: 15 },
        { debtorId: 2, creditorId: 0, amount: 100 },
        { debtorId: 3, creditorId: 2, amount: 30 },
      ],
      players: base.players.map((player) =>
        player.id === 1 ? { ...player, cash: 25 } :
        player.id === 2 ? { ...player, cash: 0 } : player,
      ),
    }

    const bobBankrupt = declareBankruptcy(state)

    expect(bobBankrupt.players[1]).toMatchObject({ bankrupt: true, cash: 0 })
    expect(bobBankrupt.players[0].cash).toBe(1525)
    expect(bobBankrupt.debt).toEqual({ debtorId: 2, creditorId: 0, amount: 100 })
    expect(bobBankrupt.pendingPayments).toEqual([
      { debtorId: 3, creditorId: 2, amount: 30 },
    ])

    const caraBankrupt = declareBankruptcy(bobBankrupt)

    expect(caraBankrupt.players[2]).toMatchObject({ bankrupt: true, cash: 0 })
    expect(caraBankrupt.players[0].cash).toBe(1525)
    expect(caraBankrupt.players[3].cash).toBe(1500)
    expect(caraBankrupt.debt).toBeNull()
    expect(caraBankrupt.pendingPayments).toEqual([])
    expect(caraBankrupt.players.filter((player) => !player.bankrupt).map((player) => player.id)).toEqual([0, 3])
    expect(caraBankrupt.current).toBe(0)
    expect(caraBankrupt.phase).toBe('roll')
    expect(caraBankrupt.dice).toEqual([4, 4])
    expect(caraBankrupt.doublesCount).toBe(1)
  })

  it('skips stale and self-referential obligations without blocking later live payments', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debtResumePhase: 'endTurn',
      debt: { debtorId: 1, creditorId: 0, amount: 10 },
      pendingPayments: [
        { debtorId: 2, creditorId: 3, amount: 25 },
        { debtorId: 2, creditorId: 2, amount: 50 },
        { debtorId: 2, creditorId: 0, amount: 30 },
      ],
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 10 }
        : player.id === 2 ? { ...player, cash: 100 }
        : player.id === 3 ? { ...player, cash: 0, bankrupt: true } : player),
    }

    const resumed = payDebt(state)

    expect(resumed.players[2].cash).toBe(70)
    expect(resumed.players[3].cash).toBe(0)
    expect(resumed.players[0].cash).toBe(1540)
    expect(resumed.debt).toBeNull()
    expect(resumed.pendingPayments).toEqual([])
    expect(resumed.phase).toBe('endTurn')
  })
})


describe('interrupted turn continuation', () => {
  it('preserves card landing state and doubles until every card payment is settled', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const setup = {
      ...base,
      players: base.players.map((player) => player.id === 0
        ? { ...player, position: 1, cash: 75 }
        : player),
      decks: {
        ...base.decks,
        chance: { draw: [13], discard: [] },
      },
    }

    const firstDebt = rollAndMove(setup, [3, 3])
    expect(firstDebt.phase).toBe('debt')
    expect(firstDebt.debt).toEqual({ debtorId: 0, creditorId: 2, amount: 25 })
    expect(firstDebt.pendingPayments).toEqual([{ debtorId: 0, creditorId: 3, amount: 50 }])
    expect(firstDebt.current).toBe(0)
    expect(firstDebt.dice).toEqual([3, 3])
    expect(firstDebt.doublesCount).toBe(1)
    expect(firstDebt.players[0].position).toBe(7)
    expect(firstDebt.lastCard?.text).toBe(CARDS.chance[13].text)
    expect(firstDebt.decks.chance.discard).toEqual([13])

    const secondDebt = payDebt({
      ...firstDebt,
      players: firstDebt.players.map((player) => player.id === 0 ? { ...player, cash: 25 } : player),
    })
    expect(secondDebt.phase).toBe('debt')
    expect(secondDebt.debt).toEqual({ debtorId: 0, creditorId: 3, amount: 50 })
    expect(secondDebt.pendingPayments).toEqual([])
    expect(secondDebt.current).toBe(0)
    expect(secondDebt.dice).toEqual([3, 3])
    expect(secondDebt.doublesCount).toBe(1)
    expect(secondDebt.players[0].position).toBe(7)
    expect(secondDebt.lastCard?.text).toBe(CARDS.chance[13].text)

    const resumed = payDebt({
      ...secondDebt,
      players: secondDebt.players.map((player) => player.id === 0 ? { ...player, cash: 50 } : player),
    })
    expect(resumed.phase).toBe('roll')
    expect(resumed.current).toBe(0)
    expect(resumed.dice).toEqual([3, 3])
    expect(resumed.doublesCount).toBe(1)
    expect(resumed.players[0].position).toBe(7)
    expect(resumed.lastCard?.text).toBe(CARDS.chance[13].text)
    expect(resumed.decks.chance.discard).toEqual([13])
    expect(resumed.debt).toBeNull()
    expect(resumed.pendingPayments).toEqual([])

    expect(rollAndMove(resumed, [2, 2]).doublesCount).toBe(2)
  })

  it('keeps a pending Jail landing action through an off-turn bankruptcy and later queued payment', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      dice: [1, 2],
      debt: { debtorId: 0, creditorId: null, amount: 30 },
      debtContinuation: { type: 'jailBail', dice: [1, 2] },
      pendingPayments: [
        { debtorId: 1, creditorId: 2, amount: 10 },
        { debtorId: 3, creditorId: 2, amount: 5 },
      ],
      players: base.players.map((player) =>
        player.id === 0
          ? { ...player, cash: 30, position: JAIL_POSITION, inJail: true, jailAttempts: 3 }
          : player.id === 1 ? { ...player, cash: 0 }
          : player.id === 3 ? { ...player, cash: 5 }
          : player,
      ),
    }

    const nextDebt = payDebt(state)
    expect(nextDebt.debt).toEqual({ debtorId: 1, creditorId: 2, amount: 10 })
    expect(nextDebt.pendingPayments).toEqual([{ debtorId: 3, creditorId: 2, amount: 5 }])
    expect(nextDebt.debtContinuation).toEqual({ type: 'jailBail', dice: [1, 2] })
    expect(nextDebt.current).toBe(0)
    expect(nextDebt.dice).toEqual([1, 2])
    expect(nextDebt.players[0]).toMatchObject({ position: JAIL_POSITION, inJail: true, jailAttempts: 3 })

    const resumed = declareBankruptcy(nextDebt)
    expect(resumed.players[1].bankrupt).toBe(true)
    expect(resumed.players[3].cash).toBe(0)
    expect(resumed.players[2].cash).toBe(1505)
    expect(resumed.current).toBe(0)
    expect(resumed.phase).toBe('auction')
    expect(resumed.auction?.propertyIndex).toBe(JAIL_POSITION + 3)
    expect(resumed.players[0]).toMatchObject({ position: JAIL_POSITION + 3, inJail: false, jailAttempts: 0 })
    expect(resumed.dice).toEqual([1, 2])
    expect(resumed.debtContinuation).toBeNull()
    expect(resumed.debt).toBeNull()
    expect(resumed.pendingPayments).toEqual([])
  })

  it('does not execute a deferred landing action after the queue ends the game', () => {
    const base = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      dice: [1, 2],
      debt: { debtorId: 1, creditorId: null, amount: 10 },
      debtContinuation: { type: 'jailBail', dice: [1, 2] },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }

    const finished = declareBankruptcy(state)
    expect(finished.phase).toBe('gameOver')
    expect(finished.players[0]).toMatchObject({ position: 0, inJail: false })
    expect(finished.dice).toBeNull()
    expect(finished.debtContinuation).toBeNull()
  })
})


describe('game-over action lock', () => {
  it('keeps every gameplay action and eligibility check inert after completion', () => {
    const base = createGame(['Ann', 'Bob'])
    const finished: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 0,
      debt: { debtorId: 1, creditorId: 0, amount: 25 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, inJail: true, jailAttempts: 2, jailFreeCards: ['chance'] as const }
        : player),
    }

    expect(rollAndMove(finished, [1, 2])).toBe(finished)
    expect(rollAndMove(finished, [99, 99])).toBe(finished)
    expect(rollForDoubles(finished, [1, 2])).toBe(finished)
    expect(buy(finished)).toBe(finished)
    expect(pass(finished)).toBe(finished)
    expect(endTurn(finished)).toBe(finished)
    expect(payBail(finished)).toBe(finished)
    expect(useJailCard(finished)).toBe(finished)
    expect(payDebt(finished)).toBe(finished)
    expect(declareBankruptcy(finished)).toBe(finished)
    expect(chargePayment(finished, 1, 0, 25)).toBe(finished)
    expect(transferMoney(finished, 1, 0, 25)).toBe(finished)
    expect(payRent(finished, 1, 0, 25)).toBe(finished)

    expect(canBuy(finished)).toBe(false)
    expect(canPayBail(finished)).toBe(false)
    expect(canPayDebt(finished)).toBe(false)
  })
})


describe('property repair cards', () => {
  it.each([
    ['chance', [3, 4], 25, 100, 50, { houses: 2 }],
    ['chance', [3, 4], 25, 100, 100, { hotel: true }],
    ['communityChest', [1, 1], 40, 115, 80, { houses: 2 }],
    ['communityChest', [1, 1], 40, 115, 115, { hotel: true }],
  ] as const)(
    'handles house-only and hotel-only developments for %s',
    (deckName, dice, houseCost, hotelCost, expected, development) => {
      const house = idx('Mediterranean Avenue')
      const hotel = idx('Oriental Avenue')
      const buildings = 'houses' in development
        ? { [house]: development.houses }
        : { [hotel]: 'hotel' as const }
      const state = setup(
        { [house]: 0, [hotel]: 0 },
        {
          players: createGame(['Ann', 'Bob']).players.map((player) =>
            player.id === 0 ? { ...player, cash: 500 } : player,
          ),
          buildings,
          decks: {
            chance: { draw: deckName === 'chance' ? [15] : [], discard: [] },
            communityChest: { draw: deckName === 'communityChest' ? [15] : [], discard: [] },
          },
        },
      )
      const next = rollAndMove(state, dice)

      expect(next.players[0].cash).toBe(500 - expected)
      expect(next.debt).toBeNull()
      expect(houseCost * ('houses' in development ? development.houses : 0) +
        hotelCost * ('hotel' in development ? 1 : 0)).toBe(expected)
    },
  )

  it.each([
    ['chance', 7, [3, 4], 25, 100, 150],
    ['communityChest', 2, [1, 1], 40, 115, 195],
  ] as const)(
    'charges the correct combined house and hotel costs for %s',
    (deckName, _position, dice, houseCost, hotelCost, expected) => {
      const houseA = idx('Mediterranean Avenue')
      const houseB = idx('Baltic Avenue')
      const hotel = idx('Oriental Avenue')
      const state = setup(
        { [houseA]: 0, [houseB]: 0, [hotel]: 0 },
        {
          players: createGame(['Ann', 'Bob']).players.map((player) =>
            player.id === 0 ? { ...player, cash: 500 } : player,
          ),
          buildings: { [houseA]: 1, [houseB]: 1, [hotel]: 'hotel' },
          decks: {
            chance: { draw: deckName === 'chance' ? [15] : [], discard: [] },
            communityChest: { draw: deckName === 'communityChest' ? [15] : [], discard: [] },
          },
        },
        0,
      )
      const next = rollAndMove(state, dice)

      expect(next.lastCard?.text).toBe(CARDS[deckName][15].text)
      expect(next.players[0].cash).toBe(500 - expected)
      expect(next.debt).toBeNull()
      expect(next.phase).not.toBe('debt')
      expect(next.message).toContain(`${expected}`)
      expect(houseCost * 2 + hotelCost).toBe(expected)
    },
  )

  it.each([
    ['chance', 7, [3, 4], 25, 100, 150],
    ['communityChest', 2, [1, 1], 40, 115, 195],
  ] as const)(
    'accepts the exact repair amount without entering debt for %s',
    (deckName, _position, dice, houseCost, hotelCost, amount) => {
      const property = idx('Mediterranean Avenue')
      const hotel = idx('Oriental Avenue')
      const state = setup(
        { [property]: 0, [hotel]: 0 },
        {
          players: createGame(['Ann', 'Bob']).players.map((player) =>
            player.id === 0 ? { ...player, cash: amount } : player,
          ),
          buildings: { [property]: 2, [hotel]: 'hotel' },
          decks: {
            chance: { draw: deckName === 'chance' ? [15] : [], discard: [] },
            communityChest: { draw: deckName === 'communityChest' ? [15] : [], discard: [] },
          },
        },
      )
      const next = rollAndMove(state, dice)

      expect(next.players[0].cash).toBe(0)
      expect(next.debt).toBeNull()
      expect(next.phase).not.toBe('debt')
      expect(houseCost * 2 + hotelCost).toBe(amount)
    },
  )

  it.each([
    ['chance', [3, 4], 150],
    ['communityChest', [1, 1], 195],
  ] as const)(
    'deducts all available cash and records the exact shortfall in debt for %s',
    (deckName, dice, amount) => {
      const houseA = idx('Mediterranean Avenue')
      const houseB = idx('Baltic Avenue')
      const hotel = idx('Oriental Avenue')
      const state = setup(
        { [houseA]: 0, [houseB]: 0, [hotel]: 0 },
        {
          players: createGame(['Ann', 'Bob']).players.map((player) =>
            player.id === 0 ? { ...player, cash: amount - 1 } : player,
          ),
          buildings: { [houseA]: 1, [houseB]: 1, [hotel]: 'hotel' },
          decks: {
            chance: { draw: deckName === 'chance' ? [15] : [], discard: [] },
            communityChest: { draw: deckName === 'communityChest' ? [15] : [], discard: [] },
          },
        },
      )
      const next = rollAndMove(state, dice)

      expect(next.players[0].cash).toBe(0)
      expect(next.debt).toEqual({ debtorId: 0, creditorId: null, amount: 1 })
      expect(next.phase).toBe('debt')
      expect(next.debtResumePhase).toBe(deckName === 'communityChest' ? 'roll' : 'endTurn')
      expect(next.message).toContain('$1 unpaid')
    },
  )

  it.each([
    ['chance', [3, 4]],
    ['communityChest', [1, 1]],
  ] as const)(
    'charges nothing and creates no debt when the player has no buildings for %s',
    (deckName, dice) => {
      const property = idx('Mediterranean Avenue')
      const state = setup(
        { [property]: 0 },
        {
          decks: {
            chance: { draw: deckName === 'chance' ? [15] : [], discard: [] },
            communityChest: { draw: deckName === 'communityChest' ? [15] : [], discard: [] },
          },
        },
      )
      const next = rollAndMove(state, dice)

      expect(next.players[0].cash).toBe(state.players[0].cash)
      expect(next.debt).toBeNull()
      expect(next.phase).not.toBe('debt')
    },
  )

  it.each([
    ['chance', [3, 4], 25, 50, 40],
    ['communityChest', [1, 1], 40, 80, 70],
  ] as const)(
    'resumes the turn after the %s repair debt is settled through building sales',
    (deckName, dice, houseCost, totalCost, initialCash) => {
      const mediterranean = idx('Mediterranean Avenue')
      const baltic = idx('Baltic Avenue')
      const state = setup(
        { [mediterranean]: 0, [baltic]: 0 },
        {
          players: createGame(['Ann', 'Bob']).players.map((player) =>
            player.id === 0 ? { ...player, cash: initialCash } : player,
          ),
          buildings: { [mediterranean]: 1, [baltic]: 1 },
          decks: {
            chance: { draw: deckName === 'chance' ? [15] : [], discard: [] },
            communityChest: { draw: deckName === 'communityChest' ? [15] : [], discard: [] },
          },
        },
      )

      const indebted = rollAndMove(state, dice)
      expect(indebted.phase).toBe('debt')
      expect(indebted.debt).toEqual({ debtorId: 0, creditorId: null, amount: totalCost - initialCash })
      expect(indebted.players[0].cash).toBe(0)
      expect(indebted.lastCard?.text).toBe(CARDS[deckName][15].text)
      expect(indebted.decks[deckName].discard).toEqual([15])

      const sold = sellBuilding(indebted, mediterranean)
      expect(sold.phase).toBe('debt')
      expect(sold.debt?.amount).toBe(totalCost - initialCash)
      expect(sold.players[0].cash).toBe(25)
      expect(sold.buildings).toEqual({ [baltic]: 1 })

      const resumed = payDebt(sold)
      expect(resumed.debt).toBeNull()
      expect(resumed.phase).toBe(deckName === 'communityChest' ? 'roll' : 'endTurn')
      expect(resumed.debtResumePhase).toBeNull()
      expect(resumed.players[0].cash).toBe(25 - (totalCost - initialCash))
      expect(resumed.lastCard?.text).toBe(CARDS[deckName][15].text)
      expect(resumed.decks[deckName].discard).toEqual([15])
      expect(resumed.current).toBe(0)
      expect(resumed.dice).toEqual(dice)
      expect(resumed.buildings).toEqual({ [baltic]: 1 })
      expect(houseCost * 2).toBe(totalCost)
    },
  )

})


describe('Debt recovery through building sales and mortgages', () => {
  it('lets the debtor sell the last house, mortgage the cleared group and settle the creditor', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const debtorState = {
      ...base,
      phase: 'debt' as const,
      debt: { debtorId: 0, creditorId: 1, amount: 55 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 as const },
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 0 }
        : player),
    }

    const sold = sellBuilding(debtorState, baltic)
    expect(sold).not.toBe(debtorState)
    expect(sold.players[0].cash).toBe(25)
    expect(sold.buildings).toEqual({})

    const mortgaged = mortgageProperty(sold, baltic)
    expect(mortgaged).not.toBe(sold)
    expect(mortgaged.players[0].cash).toBe(55)
    expect(mortgaged.mortgaged).toContain(baltic)
    expect(canPayDebt(mortgaged)).toBe(true)

    const settled = payDebt(mortgaged)
    expect(settled.debt).toBeNull()
    expect(settled.players[0].cash).toBe(0)
    expect(settled.players[1].cash).toBe(base.players[1].cash + 55)
    expect(settled.phase).toBe('endTurn')
  })
})


describe('declined-property auctions', () => {
  const auctionState = (patch: Partial<GameState> = {}) =>
    setup({}, { phase: 'decision', ...patch }, idx('Baltic Avenue'))

  it('starts in clockwise order with every solvent player, including the declining player', () => {
    const game = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const state = {
      ...auctionState({
        players: game.players.map((player) => ({
          ...player,
          bankrupt: player.id === 1 || player.id === 3,
        })),
        current: 2,
      }),
      players: game.players.map((player) => ({
        ...player,
        position: player.id === 2 ? idx('Baltic Avenue') : 0,
        bankrupt: player.id === 1 || player.id === 3,
      })),
    }

    const auction = startAuction(state)
    expect(auction.phase).toBe('auction')
    expect(auction.auction?.turnOrder).toEqual([2, 0])
    expect(auction.auction?.participants).toEqual([
      { playerId: 2, status: 'active' },
      { playerId: 0, status: 'active' },
    ])
    expect(auction.auction?.currentBidderId).toBe(2)
  })

  it('rotates bidders, accepts higher offers and awards the property to the final leader', () => {
    let state = pass(auctionState())
    expect(state.auction?.currentBidderId).toBe(0)

    state = placeAuctionBid(state, 0, 10)
    expect(state.auction?.currentBidderId).toBe(1)
    state = placeAuctionBid(state, 1, 25)
    expect(state.auction?.currentBidderId).toBe(0)
    state = dropOutOfAuction(state, 0)

    expect(state.phase).not.toBe('auction')
    expect(state.auction).toBeNull()
    expect(state.owners[idx('Baltic Avenue')]).toBe(1)
    expect(state.players[0].cash).toBe(1500)
    expect(state.players[1].cash).toBe(1475)
    expect(state.message).toContain('Bob won')
  })

  it('rejects bids that are not higher, positive whole amounts within the bidder cash', () => {
    const state = pass(auctionState())
    expect(placeAuctionBid(state, 0, 0)).toBe(state)
    expect(placeAuctionBid(state, 0, -1)).toBe(state)
    expect(placeAuctionBid(state, 0, 1.5)).toBe(state)
    expect(placeAuctionBid(state, 0, 1501)).toBe(state)
    expect(placeAuctionBid(state, 1, 10)).toBe(state)
    expect(state.phase).toBe('auction')
    expect(state.auction?.currentBid).toBe(0)
  })

  it('automatically drops a participant who cannot exceed the current offer', () => {
    const state = pass(auctionState({
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 1 ? { ...player, cash: 10 } : { ...player, position: idx('Baltic Avenue') },
      ),
    }))
    const resolved = placeAuctionBid(state, 0, 10)

    expect(resolved.phase).not.toBe('auction')
    expect(resolved.owners[idx('Baltic Avenue')]).toBe(0)
    expect(resolved.players[0].cash).toBe(1490)
    expect(resolved.players[1].cash).toBe(10)
    expect(resolved.auction).toBeNull()
  })

  it('leaves the property with the bank when every participant drops without bidding', () => {
    let state = pass(auctionState())
    state = dropOutOfAuction(state, 0)
    expect(state.auction?.currentBidderId).toBe(1)
    state = dropOutOfAuction(state, 1)

    expect(state.phase).not.toBe('auction')
    expect(state.auction).toBeNull()
    expect(state.owners[idx('Baltic Avenue')]).toBeUndefined()
    expect(state.players.map((player) => player.cash)).toEqual([1500, 1500])
    expect(state.message).toContain('remains owned by the bank')
  })

  it('clears the mortgage of a bank-auctioned property nobody bids on', () => {
    // A bankrupt player's mortgaged street goes to auction still mortgaged.
    let state = pass(auctionState())
    state = { ...state, mortgaged: [idx('Baltic Avenue')] }
    state = dropOutOfAuction(state, 0)
    state = dropOutOfAuction(state, 1)

    expect(state.owners[idx('Baltic Avenue')]).toBeUndefined()
    expect(state.mortgaged).not.toContain(idx('Baltic Avenue'))
  })

  it('automatically auctions a property when the active player cannot afford its listed price', () => {
    const base = setup({}, {
      players: createGame(['Ann', 'Bob']).players.map((player) =>
        player.id === 0 ? { ...player, cash: 1 } : player,
      ),
    })
    const landed = rollAndMove(base, [1, 2])

    expect(landed.phase).toBe('auction')
    expect(landed.auction?.propertyIndex).toBe(idx('Baltic Avenue'))
    expect(landed.auction?.turnOrder).toEqual([0, 1])
  })

  it('resumes the same player double-roll after the auction is resolved', () => {
    const state = auctionState({ dice: [1, 1], doublesCount: 1 })
    let resolved = pass(state)
    resolved = dropOutOfAuction(resolved, 0)
    resolved = dropOutOfAuction(resolved, 1)

    expect(resolved.phase).toBe('roll')
    expect(resolved.current).toBe(0)
    expect(resolved.doublesCount).toBe(1)
    expect(resolved.auction).toBeNull()
  })

  it('continues to the next player after an ordinary no-bid auction', () => {
    let resolved = pass(auctionState())
    resolved = dropOutOfAuction(resolved, 0)
    resolved = dropOutOfAuction(resolved, 1)

    expect(resolved.phase).toBe('endTurn')
    expect(endTurn(resolved).current).toBe(1)
    expect(resolved.doublesCount).toBe(0)
  })
})


describe('sequential bank property auctions', () => {
  const queuedAuctionState = (): GameState => {
    const game = createGame(['Ann', 'Bob'])
    const first = idx('Baltic Avenue')
    const second = idx('Mediterranean Avenue')
    return {
      ...game,
      phase: 'auction',
      auction: {
        propertyIndex: first,
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
        ],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
      bankAuctionQueue: { propertyIndices: [second], resumePhase: 'roll' },
      dice: [3, 3],
      doublesCount: 1,
    }
  }

  it('starts the next queued property after a no-bid auction without resuming the turn', () => {
    let state = queuedAuctionState()
    state = dropOutOfAuction(state, 0)
    state = dropOutOfAuction(state, 1)

    expect(state.phase).toBe('auction')
    expect(state.auction?.propertyIndex).toBe(idx('Mediterranean Avenue'))
    expect(state.auction?.currentBidderId).toBe(0)
    expect(state.bankAuctionQueue).toEqual({ propertyIndices: [], resumePhase: 'roll' })
    expect(state.doublesCount).toBe(1)
    expect(state.current).toBe(0)
    expect(state.owners[idx('Baltic Avenue')]).toBeUndefined()
  })

  it('clears the queue and restores the saved phase only after the final auction', () => {
    let state = queuedAuctionState()
    state = dropOutOfAuction(state, 0)
    state = dropOutOfAuction(state, 1)
    state = dropOutOfAuction(state, 0)
    state = dropOutOfAuction(state, 1)

    expect(state.phase).toBe('roll')
    expect(state.auction).toBeNull()
    expect(state.bankAuctionQueue).toBeNull()
    expect(state.owners[idx('Baltic Avenue')]).toBeUndefined()
    expect(state.owners[idx('Mediterranean Avenue')]).toBeUndefined()
    expect(state.current).toBe(0)
    expect(state.doublesCount).toBe(1)
  })

  it('settles a winning bid and proceeds to the next queued property', () => {
    let state = queuedAuctionState()
    state = placeAuctionBid(state, 0, 50)
    state = dropOutOfAuction(state, 1)

    expect(state.phase).toBe('auction')
    expect(state.auction?.propertyIndex).toBe(idx('Mediterranean Avenue'))
    expect(state.owners[idx('Baltic Avenue')]).toBe(0)
    expect(state.players[0].cash).toBe(1450)
    expect(state.current).toBe(0)
  })
})


describe('mortgaged properties in bank auctions', () => {
  const mortgagedAuctionState = (cash: number, bid: number): GameState => {
    const game = createGame(['Ann', 'Bob'])
    const first = idx('Baltic Avenue')
    const second = idx('Mediterranean Avenue')
    return {
      ...game,
      phase: 'auction',
      players: game.players.map((player) => player.id === 0 ? { ...player, cash } : player),
      auction: {
        propertyIndex: first,
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
        ],
        turnOrder: [0, 1],
        currentBidderId: 1,
        currentBid: bid,
        highestBidderId: 0,
      },
      bankAuctionQueue: { propertyIndices: [second], resumePhase: 'roll' },
      mortgaged: [first],
    }
  }

  it('charges rounded mortgage interest immediately and keeps the mortgage on the awarded property', () => {
    const state = mortgagedAuctionState(100, 50)
    const result = dropOutOfAuction(state, 1)

    expect(result.phase).toBe('auction')
    expect(result.owners[idx('Baltic Avenue')]).toBe(0)
    expect(result.mortgaged).toContain(idx('Baltic Avenue'))
    expect(result.players[0].cash).toBe(47)
    expect(result.debt).toBeNull()
    expect(result.auction?.propertyIndex).toBe(idx('Mediterranean Avenue'))
  })

  it('pauses the next bank auction when the winner cannot pay mortgage interest', () => {
    const state = mortgagedAuctionState(51, 50)
    const result = dropOutOfAuction(state, 1)

    expect(result.phase).toBe('debt')
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: 2 })
    expect(result.owners[idx('Baltic Avenue')]).toBe(0)
    expect(result.mortgaged).toContain(idx('Baltic Avenue'))
    expect(result.auction).toBeNull()
    expect(result.bankAuctionQueue).toEqual({
      propertyIndices: [idx('Mediterranean Avenue')],
      resumePhase: 'roll',
    })

    const funded: GameState = {
      ...result,
      players: result.players.map((player) => player.id === 0 ? { ...player, cash: player.cash + 2 } : player),
    }
    const paid = payDebt(funded)

    expect(paid.phase).toBe('auction')
    expect(paid.debt).toBeNull()
    expect(paid.auction?.propertyIndex).toBe(idx('Mediterranean Avenue'))
    expect(paid.bankAuctionQueue).toEqual({ propertyIndices: [], resumePhase: 'roll' })
  })
})


describe('three sequential bank property auctions', () => {
  it('awards each property independently, charges each mortgage interest, and resumes only after the final auction', () => {
    const game = createGame(['Ann', 'Bob'])
    const first = idx('Baltic Avenue')
    const second = idx('Mediterranean Avenue')
    const third = idx('Reading Railroad')
    let state: GameState = {
      ...game,
      phase: 'auction',
      players: game.players.map((player) => player.id === 0 ? { ...player, cash: 1000 } : player),
      auction: {
        propertyIndex: first,
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
        ],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
      bankAuctionQueue: { propertyIndices: [second, third], resumePhase: 'endTurn' },
      mortgaged: [first, third],
    }

    state = placeAuctionBid(state, 0, 50)
    state = dropOutOfAuction(state, 1)
    expect(state.auction?.propertyIndex).toBe(second)
    expect(state.owners[first]).toBe(0)
    expect(state.players[0].cash).toBe(947)

    state = placeAuctionBid(state, 0, 60)
    state = dropOutOfAuction(state, 1)
    expect(state.auction?.propertyIndex).toBe(third)
    expect(state.owners[second]).toBe(0)
    expect(state.players[0].cash).toBe(887)

    state = placeAuctionBid(state, 0, 70)
    state = dropOutOfAuction(state, 1)

    expect(state.phase).toBe('endTurn')
    expect(state.auction).toBeNull()
    expect(state.bankAuctionQueue).toBeNull()
    expect(state.owners).toMatchObject({ [first]: 0, [second]: 0, [third]: 0 })
    expect(state.mortgaged).toEqual([first, third])
    expect(state.players[0].cash).toBe(807)
  })
})


describe('player trades', () => {
  const mediterranean = idx('Mediterranean Avenue')
  const boardwalk = idx('Boardwalk')
  const offer = { cash: 100, properties: [mediterranean], jailFreeCards: ['chance'] as const }
  const request = { cash: 50, properties: [boardwalk], jailFreeCards: ['communityChest'] as const }

  function tradeState(patch: Partial<GameState> = {}) {
    const base = setup({ [mediterranean]: 0, [boardwalk]: 1 }, {
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      ...patch,
    })
    return base
  }

  it('validates, proposes and atomically exchanges cash, properties and Jail Free cards', () => {
    const state = tradeState()
    expect(validateTrade(state, 0, 1, offer, request)).toBe(true)

    const proposed = proposeTrade(state, 0, 1, offer, request)
    expect(proposed.phase).toBe('trade')
    expect(proposed.trade).toMatchObject({
      proposerId: 0,
      recipientId: 1,
      offer,
      request,
      resumePhase: 'roll',
    })
    expect(proposed.players).toEqual(state.players)
    expect(proposed.owners).toEqual(state.owners)

    const accepted = acceptTrade(proposed, 1)
    expect(accepted.phase).toBe('roll')
    expect(accepted.trade).toBeNull()
    expect(accepted.players.map((player) => player.cash)).toEqual([1450, 1550])
    expect(accepted.players.map((player) => player.jailFreeCards)).toEqual([
      ['communityChest'],
      ['chance'],
    ])
    expect(accepted.owners).toEqual({ [mediterranean]: 1, [boardwalk]: 0 })
    expect(accepted.decks).toEqual(state.decks)
  })

  it('rejects an offer without transferring or changing any assets', () => {
    const state = proposeTrade(tradeState(), 0, 1, offer, request)
    const rejected = rejectTrade(state, 1)
    expect(rejected.phase).toBe('roll')
    expect(rejected.trade).toBeNull()
    expect(rejected.players).toEqual(state.players)
    expect(rejected.owners).toEqual(state.owners)
    expect(rejectTrade(state, 0)).toBe(state)
  })

  it.each([
    ['cash above available funds', { ...offer, cash: 1501 }, request, {}],
    ['a property not owned by the proposer', { ...offer, properties: [boardwalk] }, request, {}],
    ['a Jail Free card not held by the proposer', { ...offer, jailFreeCards: ['communityChest'] }, request, {}],
    ['a property in a developed colour group', { ...offer, properties: [idx('Baltic Avenue')] }, request, {
      buildings: { [mediterranean]: 1 },
      owners: { [mediterranean]: 0, [idx('Baltic Avenue')]: 0, [boardwalk]: 1 },
    }],
  ])('rejects invalid trade: %s', (_label, invalidOffer, invalidRequest, patch) => {
    const state = tradeState(patch as Partial<GameState>)
    expect(validateTrade(state, 0, 1, invalidOffer as TradeAssets, invalidRequest as TradeAssets)).toBe(false)
    expect(proposeTrade(state, 0, 1, invalidOffer as TradeAssets, invalidRequest as TradeAssets)).toBe(state)
  })

  it('rejects self-trades, inactive proposers, bankrupt recipients and empty offers', () => {
    const state = tradeState()
    expect(validateTrade(state, 0, 0, offer, request)).toBe(false)
    expect(validateTrade({ ...state, current: 1 }, 0, 1, offer, request)).toBe(false)
    expect(validateTrade({
      ...state,
      players: state.players.map((player) => player.id === 1 ? { ...player, bankrupt: true } : player),
    }, 0, 1, offer, request)).toBe(false)
    const empty = { cash: 0, properties: [], jailFreeCards: [] }
    expect(validateTrade(state, 0, 1, empty, empty)).toBe(false)
  })

  it('rejects trades outside the allowed phases and while another blocking flow exists', () => {
    const state = tradeState()
    for (const phase of ['auction', 'debt', 'trade', 'gameOver'] as const) {
      expect(validateTrade({ ...state, phase }, 0, 1, offer, request)).toBe(false)
    }
    expect(validateTrade({ ...state, debt: { debtorId: 0, creditorId: 1, amount: 10 } }, 0, 1, offer, request)).toBe(false)
    expect(validateTrade({ ...state, auction: {
      propertyIndex: mediterranean,
      participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
      turnOrder: [0, 1],
      currentBidderId: 0,
      currentBid: 0,
      highestBidderId: null,
    } }, 0, 1, offer, request)).toBe(false)
  })

  it('rejects a bankrupt proposer and a recipient without enough cash for their side', () => {
    const state = tradeState()
    expect(validateTrade({
      ...state,
      players: state.players.map((player) => player.id === 0 ? { ...player, bankrupt: true } : player),
    }, 0, 1, offer, request)).toBe(false)
    expect(validateTrade({
      ...state,
      players: state.players.map((player) => player.id === 1 ? { ...player, cash: 49 } : player),
    }, 0, 1, offer, request)).toBe(false)
  })

  it('rejects duplicate properties, duplicate cards beyond the available count and invalid cash values', () => {
    const state = tradeState()
    expect(validateTrade(state, 0, 1, { ...offer, properties: [mediterranean, mediterranean] }, request)).toBe(false)
    expect(validateTrade(state, 0, 1, { ...offer, jailFreeCards: ['chance', 'chance'] }, request)).toBe(false)
    expect(validateTrade(state, 0, 1, { ...offer, cash: Number.NaN }, request)).toBe(false)
    expect(validateTrade(state, 0, 1, { ...offer, cash: -1 }, request)).toBe(false)
    expect(validateTrade(state, 0, 1, { ...offer, properties: [SPACES.length] }, request)).toBe(false)
  })

  it('rejects a property in a colour group with buildings even when another property is offered', () => {
    const baltic = idx('Baltic Avenue')
    const state = tradeState({
      owners: { [mediterranean]: 0, [baltic]: 0, [boardwalk]: 1 },
      buildings: { [baltic]: 1 },
    })
    expect(validateTrade(state, 0, 1, { ...offer, properties: [mediterranean] }, request)).toBe(false)
  })

  it('charges each recipient 10% mortgage interest rounded up per property and preserves mortgages', () => {
    const state = tradeState({ mortgaged: [mediterranean, boardwalk] })
    const accepted = acceptTrade(proposeTrade(state, 0, 1, offer, request), 1)

    expect(accepted.phase).toBe('roll')
    expect(accepted.debt).toBeNull()
    expect(accepted.players.map((player) => player.cash)).toEqual([1430, 1547])
    expect(accepted.owners).toEqual({ [mediterranean]: 1, [boardwalk]: 0 })
    expect(accepted.mortgaged).toEqual([mediterranean, boardwalk])
    // $60 properties each incur $3, while Boardwalk incurs $20.
    expect(accepted.message).toContain('mortgage transfer interest')
  })

  it('rounds mortgage transfer interest up separately for each property', () => {
    const electric = idx('Electric Company')
    const water = idx('Water Works')
    const state = tradeState({
      owners: { [electric]: 0, [water]: 0, [boardwalk]: 1 },
      mortgaged: [electric, water],
    })
    const utilityOffer = { cash: 0, properties: [electric, water], jailFreeCards: [] }
    const boardwalkRequest = { cash: 0, properties: [boardwalk], jailFreeCards: [] }
    const accepted = acceptTrade(proposeTrade(state, 0, 1, utilityOffer, boardwalkRequest), 1)

    // Each utility has a $75 mortgage value: ceil($7.50) + ceil($7.50) = $16.
    expect(accepted.players[1].cash).toBe(1484)
    expect(accepted.mortgaged).toEqual([electric, water])
  })

  it('uses the debt flow for unpaid mortgage transfer interest and queues the other participant payment', () => {
    const state = tradeState({
      mortgaged: [mediterranean, boardwalk],
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 1
        ? { ...player, cash: 0, jailFreeCards: ['communityChest'] as const }
        : { ...player, jailFreeCards: ['chance'] as const }),
    })
    const noCashOffer = { cash: 0, properties: [mediterranean], jailFreeCards: ['chance'] as const }
    const noCashRequest = { cash: 0, properties: [boardwalk], jailFreeCards: ['communityChest'] as const }
    const accepted = acceptTrade(proposeTrade(state, 0, 1, noCashOffer, noCashRequest), 1)

    expect(accepted.phase).toBe('debt')
    expect(accepted.debt).toEqual({ debtorId: 1, creditorId: null, amount: 3 })
    expect(accepted.pendingPayments).toEqual([{ debtorId: 0, creditorId: null, amount: 20 }])
    expect(accepted.debtResumePhase).toBe('roll')
    expect(accepted.mortgaged).toEqual([mediterranean, boardwalk])

    const funded = {
      ...accepted,
      players: accepted.players.map((player) => player.id === 1 ? { ...player, cash: 3 } : player),
    }
    const resolved = payDebt(funded)
    expect(resolved.phase).toBe('roll')
    expect(resolved.debt).toBeNull()
    expect(resolved.pendingPayments).toEqual([])
    expect(resolved.players.map((player) => player.cash)).toEqual([1480, 0])
    expect(resolved.mortgaged).toEqual([mediterranean, boardwalk])
  })

  it('allows the debtor to propose a trade and restores debt unchanged when it is rejected', () => {
    const state = tradeState({
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 200 },
      debtResumePhase: 'roll',
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0
        ? { ...player, cash: 0, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
    })
    const debtOffer = { cash: 0, properties: [mediterranean], jailFreeCards: ['chance'] as const }
    const debtRequest = { cash: 250, properties: [], jailFreeCards: [] }

    expect(validateTrade(state, 0, 1, debtOffer, debtRequest)).toBe(true)
    const proposed = proposeTrade(state, 0, 1, debtOffer, debtRequest)
    expect(proposed.phase).toBe('trade')
    expect(proposed.debt).toEqual(state.debt)
    expect(proposed.debtResumePhase).toBe('roll')

    const rejected = rejectTrade(proposed, 1)
    expect(rejected.phase).toBe('debt')
    expect(rejected.debt).toEqual(state.debt)
    expect(rejected.debtResumePhase).toBe('roll')
    expect(rejected.players).toEqual(state.players)
  })

  it('uses incoming trade cash to clear the debt and resume the interrupted turn', () => {
    const state = tradeState({
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 200 },
      debtResumePhase: 'decision',
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0
        ? { ...player, cash: 0, jailFreeCards: ['chance'] as const }
        : { ...player, cash: 500, jailFreeCards: ['communityChest'] as const }),
    })
    const debtOffer = { cash: 0, properties: [mediterranean], jailFreeCards: ['chance'] as const }
    const debtRequest = { cash: 250, properties: [], jailFreeCards: [] }
    const accepted = acceptTrade(proposeTrade(state, 0, 1, debtOffer, debtRequest), 1)

    expect(accepted.phase).toBe('decision')
    expect(accepted.trade).toBeNull()
    expect(accepted.debt).toBeNull()
    expect(accepted.pendingPayments).toEqual([])
    expect(accepted.debtResumePhase).toBeNull()
    expect(accepted.players.map((player) => player.cash)).toEqual([50, 450])
    expect(accepted.owners[mediterranean]).toBe(1)
  })

  it('keeps the existing payment queue behind a debt trade and resumes only after every payment clears', () => {
    const state = tradeState({
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 100 },
      debtResumePhase: 'endTurn',
      pendingPayments: [{ debtorId: 1, creditorId: null, amount: 25 }],
      players: createGame(['Ann', 'Bob']).players.map((player) => player.id === 0
        ? { ...player, cash: 0, jailFreeCards: ['chance'] as const }
        : { ...player, cash: 100, jailFreeCards: ['communityChest'] as const }),
    })
    const debtOffer = { cash: 0, properties: [mediterranean], jailFreeCards: ['chance'] as const }
    const debtRequest = { cash: 100, properties: [], jailFreeCards: [] }
    const accepted = acceptTrade(proposeTrade(state, 0, 1, debtOffer, debtRequest), 1)

    expect(accepted.phase).toBe('debt')
    expect(accepted.debt).toEqual({ debtorId: 1, creditorId: null, amount: 25 })
    expect(accepted.pendingPayments).toEqual([])
    expect(accepted.debtResumePhase).toBe('endTurn')

    const funded = {
      ...accepted,
      players: accepted.players.map((player) => player.id === 1 ? { ...player, cash: 25 } : player),
    }
    const resumed = payDebt(funded)
    expect(resumed.phase).toBe('endTurn')
    expect(resumed.debt).toBeNull()
    expect(resumed.pendingPayments).toEqual([])
    expect(resumed.debtResumePhase).toBeNull()
    expect(resumed.players.map((player) => player.cash)).toEqual([0, 0])
  })

  it('revalidates assets at acceptance and leaves the pending offer intact if they changed', () => {
    const proposed = proposeTrade(tradeState(), 0, 1, offer, request)
    const changed = {
      ...proposed,
      players: proposed.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }
    expect(acceptTrade(changed, 1)).toBe(changed)
    expect(changed.trade).not.toBeNull()
  })
})
