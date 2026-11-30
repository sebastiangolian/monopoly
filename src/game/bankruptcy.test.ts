import { describe, expect, it } from 'vitest'
import { INCOME_TAX_AMOUNT, SPACES } from '../board/spaces'
import { CARDS } from './cards'
import {
  JAIL_BAIL,
  JAIL_POSITION,
  createGame,
  endTurn,
  payDebt,
  rollAndMove,
  rollForDoubles,
} from './rules'
import type { GameState } from './state'

const index = (name: string) => SPACES.findIndex((space) => space.name === name)

describe('unaffordable mandatory payments', () => {
  it('pauses on unaffordable rent without a negative balance', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 1, cash: 1 } : player),
      owners: { [index('Baltic Avenue')]: 1 },
    }

    const result = rollAndMove(state, [1, 2])

    expect(result.players[0].cash).toBe(0)
    expect(result.players[1].cash).toBe(1501)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 3 })
    expect(result.phase).toBe('debt')
  })

  it('pauses on unaffordable tax without a negative balance', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 1, cash: 50 } : player),
    }

    const result = rollAndMove(state, [1, 2])

    expect(result.players[0].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: INCOME_TAX_AMOUNT - 50 })
    expect(result.phase).toBe('debt')
  })

  it('pauses on an unaffordable Chance card payment and blocks further play', () => {
    const game = createGame(['Ann', 'Bob'])
    const cardId = CARDS.chance.findIndex((card) => card.text.startsWith('Speeding fine'))
    const state: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, cash: 5 } : player),
      decks: { ...game.decks, chance: { draw: [cardId], discard: [] } },
    }

    const result = rollAndMove(state, [3, 4])

    expect(result.players[0].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: 10 })
    expect(result.phase).toBe('debt')
    expect(rollAndMove(result, [1, 1])).toBe(result)
    expect(endTurn(result)).toBe(result)
  })

  it('pauses on unaffordable mandatory bail after the third failed Jail roll', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      current: 1,
      phase: 'jail',
      players: game.players.map((player) => player.id === 1
        ? { ...player, position: JAIL_POSITION, inJail: true, jailAttempts: 2, cash: 20 }
        : player),
    }

    const result = rollForDoubles(state, [1, 2])

    expect(result.players[1].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 1, creditorId: null, amount: JAIL_BAIL - 20 })
    expect(result.players[1]).toMatchObject({ position: JAIL_POSITION, inJail: true, jailAttempts: 3 })
    expect(result.phase).toBe('debt')
  })

  it('resumes the forced-bail sequence only after the full debt is paid', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      current: 1,
      phase: 'jail',
      players: game.players.map((player) => player.id === 1
        ? { ...player, position: JAIL_POSITION, inJail: true, jailAttempts: 2, cash: 20 }
        : player),
    }
    const indebted = rollForDoubles(state, [1, 2])
    const funded = {
      ...indebted,
      players: indebted.players.map((player) => player.id === 1
        ? { ...player, cash: JAIL_BAIL - 20 }
        : player),
    }

    const paid = payDebt(funded)

    expect(paid.debt).toBeNull()
    expect(paid.players[1]).toMatchObject({
      cash: 0,
      position: JAIL_POSITION + 3,
      inJail: false,
      jailAttempts: 0,
    })
    expect(paid.phase).toBe('decision')
  })
})
