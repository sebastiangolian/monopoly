import { describe, expect, it } from 'vitest'
import { EDITIONS, europeEdition, getEdition, polandEdition, usaEdition } from './index'
import { createEdition } from './shared'
import { createGame } from '../game/rules'
import type { Edition } from './types'

const groups = ['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue'] as const
function validateEdition(edition: Edition) {
  const ids = edition.spaces.map(({ id }) => id)
  const idSet = new Set(ids)
  expect(edition.id).toBeTruthy()
  expect(ids).toHaveLength(40)
  expect(idSet.size).toBe(40)
  expect(edition.spaces[0].space.type).toBe('corner')
  expect(edition.spaces[0].space).toMatchObject({ kind: 'go' })
  for (const index of [10, 20, 30]) expect(edition.spaces[index].space.type).toBe('corner')
  expect([5, 15, 25, 35].map((index) => edition.spaces[index].space.type)).toEqual(['railroad', 'railroad', 'railroad', 'railroad'])
  expect([12, 28].map((index) => edition.spaces[index].space.type)).toEqual(['utility', 'utility'])
  expect(Object.keys(edition.colourGroups).sort()).toEqual([...groups].sort())

  const groupedIds = groups.flatMap((group) => {
    const members = edition.colourGroups[group]
    expect(members.length).toBeGreaterThan(0)
    members.forEach((id) => {
      expect(idSet.has(id)).toBe(true)
      expect(edition.spaces.find(({ id: candidate }) => candidate === id)?.space.type).toBe('property')
      expect(edition.spaces.find(({ id: candidate }) => candidate === id)?.space).toHaveProperty('group', group)
    })
    return members
  })
  const propertyIds = edition.spaces.filter(({ space }) => space.type === 'property').map(({ id }) => id)
  const purchasableIds = edition.spaces.filter(({ space }) =>
    space.type === 'property' || space.type === 'railroad' || space.type === 'utility',
  ).map(({ id }) => id)
  expect(propertyIds).toHaveLength(22)
  expect(groupedIds).toHaveLength(22)
  expect(new Set(groupedIds).size).toBe(22)
  expect([...groupedIds].sort()).toEqual([...propertyIds].sort())

  expect(edition.spaces.filter(({ space }) => space.type === 'railroad')).toHaveLength(4)
  expect(edition.spaces.filter(({ space }) => space.type === 'utility')).toHaveLength(2)
  expect(Object.values(edition.corners)).toHaveLength(4)
  expect(new Set(Object.values(edition.corners)).size).toBe(4)
  for (const [kind, id] of Object.entries(edition.corners)) {
    expect(idSet.has(id)).toBe(true)
    expect(edition.spaces.find(({ id: candidate }) => candidate === id)?.space).toMatchObject({ type: 'corner', kind })
  }
  expect(edition.economy.startingCash).toBeGreaterThan(0)
  expect(edition.economy.goSalary).toBeGreaterThan(0)
  expect(edition.economy.jailBail).toBeGreaterThan(0)
  expect(edition.economy.incomeTax).toBeGreaterThan(0)
  expect(edition.economy.luxuryTax).toBeGreaterThan(0)
  expect(edition.economy.repairs.house).toBeGreaterThan(0)
  expect(edition.economy.repairs.hotel).toBeGreaterThan(0)
  expect(edition.mortgage.valueRatio).toBeGreaterThan(0)
  expect(edition.mortgage.interestRate).toBeGreaterThanOrEqual(0)

  if (edition.pricing.mode === 'custom') {
    expect(Object.keys(edition.pricing.propertyRents).sort()).toEqual([...propertyIds].sort())
    Object.values(edition.pricing.propertyRents).forEach((rents) => {
      expect(rents).toHaveLength(6)
      rents.forEach((rent) => expect(Number.isSafeInteger(rent) && rent >= 0).toBe(true))
    })
    expect(edition.pricing.railroadRents).toHaveLength(4)
    expect(edition.pricing.utilityMultipliers).toHaveLength(2)
    expect(Object.keys(edition.pricing.houseCosts).sort()).toEqual([...groups].sort())
    Object.values(edition.pricing.railroadRents).forEach((rent) => expect(Number.isSafeInteger(rent) && rent > 0).toBe(true))
    Object.values(edition.pricing.utilityMultipliers).forEach((multiplier) => expect(Number.isFinite(multiplier) && multiplier > 0).toBe(true))
    Object.values(edition.pricing.houseCosts).forEach((cost) => expect(Number.isSafeInteger(cost) && cost > 0).toBe(true))
    Object.keys(edition.pricing.prices ?? {}).forEach((id) => expect(purchasableIds).toContain(id))
    Object.keys(edition.pricing.mortgageValues ?? {}).forEach((id) => expect(purchasableIds).toContain(id))
  }

  for (const deckName of ['chance', 'communityChest'] as const) {
    const cards = edition.decks[deckName]
    expect(cards).toHaveLength(16)
    expect(new Set(cards.map(({ id }) => id)).size).toBe(cards.length)
    cards.forEach((card) => {
      expect(card.id).toBeTruthy()
      expect(card.text).toBeTruthy()
      if (card.effect.type === 'moveTo') expect(idSet.has(card.effect.spaceId)).toBe(true)
      if ('amount' in card.effect) expect(card.effect.amount).toBeGreaterThanOrEqual(0)
      if (card.effect.type === 'repair') {
        expect(card.effect.houseCost).toBeGreaterThanOrEqual(0)
        expect(card.effect.hotelCost).toBeGreaterThanOrEqual(0)
      }
      if (card.effect.type === 'nearest') expect(['railroad', 'utility']).toContain(card.effect.kind)
    })
  }
}

describe('edition registry', () => {
  it('registers the three supported editions with matching identifiers', () => {
    expect(Object.keys(EDITIONS).sort()).toEqual(['europe', 'poland', 'usa'])
    Object.entries(EDITIONS).forEach(([id, edition]) => expect(edition.id).toBe(id))
  })

  it.each(Object.entries(EDITIONS))('validates the complete %s board, economy and decks', (_id, edition) => {
    validateEdition(edition)
  })

  it('preserves the classic USA economy and board pricing baseline', () => {
    expect(usaEdition.currency).toMatchObject({ symbol: '$', position: 'before', groupSeparator: ',' })
    expect(usaEdition.economy).toMatchObject({
      startingCash: 1500, goSalary: 200, jailBail: 50, incomeTax: 200, luxuryTax: 100,
    })
    expect(usaEdition.spaces[1].space.name).toBe('Mediterranean Avenue')
    expect(europeEdition.spaces[1].space.name).toBe('Dublin')
    expect(polandEdition.spaces[1].space.name).toBe('Gdańsk')
    expect(europeEdition.currency.symbol).toBe('€')
    expect(polandEdition.currency).toMatchObject({ symbol: 'zł', position: 'after', groupSeparator: ' ' })
  })

  it('supports a fourth test-only edition through the shared data factory', () => {
    const fourth = createEdition('test-fourth', 'Test Fourth', 'Fixture edition.', {
      symbol: '¤', position: 'after', decimalSeparator: '.', groupSeparator: ',', fractionDigits: 0,
    }, { 1: 'Test City' })
    validateEdition(fourth)
    expect(fourth.spaces[1].space.name).toBe('Test City')
    const registry = EDITIONS as unknown as Record<string, Edition>
    registry[fourth.id] = fourth
    try {
      expect(getEdition(fourth.id)).toBe(fourth)
      expect(createGame(['Ann', 'Bob'], { editionId: fourth.id }).editionId).toBe(fourth.id)
    } finally {
      delete registry[fourth.id]
    }
    expect(getEdition('usa')).toBe(usaEdition)
  })

  it('rejects unknown registry identifiers', () => {
    expect(() => getEdition('not-registered')).toThrow(RangeError)
  })
})
