import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { availableHotelSupply, availableHouseSupply, buildHouse, buildHotel, createGame, MAX_HOTELS, MAX_HOUSES } from '../rules'
import type { GameState } from '../state'
import { getCashReserve } from './cash-reserve'
import { chooseHouseToBuild, chooseHotelToBuild } from './building-strategy'

function completeGroupState(development = 0, cash = 1500): GameState {
  const state = createState()
  const edition = getEdition(state.editionId)
  const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)
  if (!group) throw new Error('Expected at least one colour group.')
  const propertyIndexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
  const opponentPosition = (propertyIndexes[0] - 7 + edition.spaces.length) % edition.spaces.length

  return {
    ...state,
    owners: Object.fromEntries(propertyIndexes.map((index) => [index, 0])),
    buildings: Object.fromEntries(propertyIndexes.map((index) => [index, development])) as GameState['buildings'],
    players: state.players.map((player) => player.id === 0
      ? { ...player, controller: 'computer' as const, cash }
      : { ...player, position: opponentPosition }),
  }
}

function createState(): GameState {
  const edition = getEdition('usa')
  return {
    ...createGame(['CPU', 'Human']),
    editionId: edition.id,
  }
}

describe('computer building strategy', () => {
  it('selects a house investment on a complete, unmortgaged group', () => {
    const state = completeGroupState()
    const candidate = chooseHouseToBuild(state, 0)
    expect(candidate).not.toBeNull()
    expect(candidate?.expectedRentIncrease).toBeGreaterThan(0)
    expect(state.owners[candidate!.propertyIndex]).toBe(0)
  })

  it('builds evenly by choosing only a least-developed street', () => {
    const state = completeGroupState(0)
    const edition = getEdition(state.editionId)
    const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
    const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const uneven: GameState = {
      ...state,
      buildings: { [indexes[0]]: 1 },
    }
    const candidate = chooseHouseToBuild(uneven, 0)
    expect(candidate).not.toBeNull()
    expect(candidate?.propertyIndex).toBe(indexes[1])
  })

  it('identifies the third-house investment level for its strategic preference', () => {
    const candidate = chooseHouseToBuild(completeGroupState(2, 3000), 0)
    expect(candidate).not.toBeNull()
    expect(candidate?.currentLevel).toBe(2)
  })

  it('declines building when the investment would consume the required reserve', () => {
    const state = completeGroupState(0)
    const player = state.players.find((entry) => entry.id === 0)!
    const constrained: GameState = {
      ...state,
      players: state.players.map((entry) => entry.id === 0
        ? { ...entry, cash: getCashReserve(state, 0) + 10 }
        : entry),
    }
    expect(player.cash).toBeGreaterThan(0)
    expect(chooseHouseToBuild(constrained, 0)).toBeNull()
  })

  it('preserves the dynamic cash reserve after selecting a build', () => {
    const state = completeGroupState()
    const candidate = chooseHouseToBuild(state, 0)
    expect(candidate).not.toBeNull()
    const player = state.players.find((entry) => entry.id === 0)!
    expect(player.cash - candidate!.cost).toBeGreaterThanOrEqual(getCashReserve(state, 0))
    const next = buildHouse(state, candidate!.propertyIndex)
    expect(next).not.toBe(state)
    expect(next.players.find((entry) => entry.id === 0)!.cash)
      .toBeGreaterThanOrEqual(getCashReserve(next, 0))
  })

  it('does not build on an incomplete or mortgaged group', () => {
    const state = completeGroupState()
    const edition = getEdition(state.editionId)
    const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
    const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    expect(chooseHouseToBuild({ ...state, owners: { [indexes[0]]: 0 } }, 0)).toBeNull()
    expect(chooseHouseToBuild({ ...state, mortgaged: [indexes[0]] }, 0)).toBeNull()
  })

  it('never returns an investment rejected by the authoritative build rule', () => {
    const state = completeGroupState()
    const edition = getEdition(state.editionId)
    const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
    const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    const invalidStates: GameState[] = [
      { ...state, owners: { [indexes[0]]: 0 } },
      { ...state, mortgaged: [indexes[0]] },
      { ...state, buildings: { [indexes[0]]: 4, [indexes[1]]: 4 } },
      { ...state, players: state.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player) },
    ]
    for (const invalid of invalidStates) {
      const candidate = chooseHouseToBuild(invalid, 0)
      if (candidate) expect(buildHouse(invalid, candidate.propertyIndex)).toBe(invalid)
    }
  })

  it('respects the bank supply of 32 houses', () => {
    const state = completeGroupState()
    const edition = getEdition(state.editionId)
    const otherProperty = edition.spaces.findIndex((entry, index) =>
      entry.space.type === 'property' && state.owners[index] === undefined,
    )
    const otherIndexes = getEdition(state.editionId).spaces
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry, index }) => entry.space.type === 'property' &&
        state.owners[index] !== 0 && index !== otherProperty)
      .slice(0, 8)
      .map(({ index }) => index)
    // Eight other streets with four houses each exhaust the 32-piece bank
    // while leaving this player's target group available for development.
    const allHousesUsed: GameState = {
      ...state,
      buildings: {
        ...state.buildings,
        ...Object.fromEntries(otherIndexes.map((index) => [index, 4])),
      },
    }
    expect(availableHouseSupply(allHousesUsed)).toBe(0)
    expect(chooseHouseToBuild(allHousesUsed, 0)).toBeNull()
    expect(MAX_HOUSES).toBe(32)
  })

  it('does not act for a human player or outside the active turn', () => {
    const state = completeGroupState()
    expect(chooseHouseToBuild({
      ...state,
      players: state.players.map((player) => ({ ...player, controller: 'human' as const })),
    }, 0)).toBeNull()
    expect(chooseHouseToBuild({ ...state, current: 1 }, 0)).toBeNull()
  })
})


describe('computer hotel upgrade strategy', () => {
  it('selects a profitable hotel upgrade on a fully developed group', () => {
    const state = completeGroupState(4)
    const candidate = chooseHotelToBuild(state, 0)
    expect(candidate).not.toBeNull()
    expect(candidate?.expectedRentIncrease).toBeGreaterThan(0)
    expect(state.buildings[candidate!.propertyIndex]).toBe(4)
  })

  it('preserves the dynamic cash reserve after paying for a hotel', () => {
    const state = completeGroupState(4)
    const candidate = chooseHotelToBuild(state, 0)
    expect(candidate).not.toBeNull()
    const next = buildHotel(state, candidate!.propertyIndex)
    expect(next).not.toBe(state)
    expect(next.buildings[candidate!.propertyIndex]).toBe('hotel')
    expect(next.players.find((player) => player.id === 0)!.cash)
      .toBeGreaterThanOrEqual(getCashReserve(next, 0))
  })

  it('returns four houses to the bank when a hotel is built', () => {
    const state = completeGroupState(4)
    const before = availableHouseSupply(state)
    const candidate = chooseHotelToBuild(state, 0)
    expect(candidate).not.toBeNull()
    const next = buildHotel(state, candidate!.propertyIndex)
    expect(availableHouseSupply(next)).toBe(before + 4)
    expect(availableHotelSupply(next)).toBe(availableHotelSupply(state) - 1)
  })

  it('can upgrade to a hotel when the bank has no houses available', () => {
    const state = completeGroupState(4)
    const edition = getEdition(state.editionId)
    const otherIndexes = edition.spaces
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry, index }) => entry.space.type === 'property' &&
        state.owners[index] !== 0 && !Object.prototype.hasOwnProperty.call(state.buildings, index))
      .slice(0, 6)
      .map(({ index }) => index)
    const noHouses: GameState = {
      ...state,
      buildings: {
        ...state.buildings,
        ...Object.fromEntries(otherIndexes.map((index) => [index, 4])),
      },
    }
    expect(availableHouseSupply(noHouses)).toBe(0)
    const candidate = chooseHotelToBuild(noHouses, 0)
    expect(candidate).not.toBeNull()
    const next = buildHotel(noHouses, candidate!.propertyIndex)
    expect(next).not.toBe(noHouses)
    expect(availableHouseSupply(next)).toBe(4)
  })

  it('does not propose an upgrade when the bank has no hotels', () => {
    const state = completeGroupState(4)
    const fullHotelBank: GameState = {
      ...state,
      buildings: Object.fromEntries(
        Array.from({ length: MAX_HOTELS }, (_, index) => [100 + index, 'hotel']),
      ),
    }
    expect(availableHotelSupply(fullHotelBank)).toBe(0)
    expect(chooseHotelToBuild(fullHotelBank, 0)).toBeNull()
  })

  it('does not upgrade incomplete or mortgaged colour groups', () => {
    const state = completeGroupState(4)
    const edition = getEdition(state.editionId)
    const group = Object.values(edition.colourGroups).find((indexes) => indexes.length >= 2)!
    const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
    expect(chooseHotelToBuild({
      ...state,
      buildings: { [indexes[0]]: 4 },
    }, 0)).toBeNull()
    expect(chooseHotelToBuild({ ...state, mortgaged: [indexes[0]] }, 0)).toBeNull()
  })
})

describe('difficulty-adjusted building appetite', () => {
  it('scales investment preference by the active computer seat difficulty', () => {
    const base = completeGroupState(0, 6000)
    const candidateFor = (difficulty: 'easy' | 'normal' | 'hard') => {
      const state = {
        ...base,
        players: base.players.map((player) => player.id === 0
          ? { ...player, difficulty }
          : player),
      }
      return chooseHouseToBuild(state, 0)
    }
    const easy = candidateFor('easy')
    const normal = candidateFor('normal')
    const hard = candidateFor('hard')
    expect(easy).not.toBeNull()
    expect(normal).not.toBeNull()
    expect(hard).not.toBeNull()
    expect(hard!.score).toBeGreaterThan(normal!.score)
    expect(normal!.score).toBeGreaterThan(easy!.score)
  })
})
