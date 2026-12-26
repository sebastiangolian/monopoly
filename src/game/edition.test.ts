import { describe, expect, it } from 'vitest'
import { EDITIONS, getEdition } from '../editions'
import { calculateRent, createGame } from './rules'

describe('edition-aware game rules', () => {
  it.each(Object.keys(EDITIONS))('creates a game using the %s board and economy', (editionId) => {
    const edition = getEdition(editionId)
    const game = createGame(['Ann', 'Bob'], { editionId, seed: 123 })
    expect(game.editionId).toBe(edition.id)
    expect(game.players.map(({ cash }) => cash)).toEqual([
      edition.economy.startingCash,
      edition.economy.startingCash,
    ])
    expect(edition.spaces).toHaveLength(40)
    expect(edition.spaces[1].space.name).toBe(
      editionId === 'usa' ? 'Mediterranean Avenue' : editionId === 'europe' ? 'Dublin' : editionId === 'spain' ? 'Badajoz' : 'Gdańsk',
    )
  })

  it.each(Object.keys(EDITIONS))('calculates property rent from the selected %s edition', (editionId) => {
    const edition = getEdition(editionId)
    expect(calculateRent(1, { 1: 0 }, 7, [], {}, edition)).toBe(
      edition.pricing.mode === 'custom' ? edition.pricing.propertyRents[edition.spaces[1].id][0] : 2,
    )
  })

  it('keeps the original USA edition as the default for new games', () => {
    expect(createGame(['Ann', 'Bob']).editionId).toBe('usa')
  })
})
