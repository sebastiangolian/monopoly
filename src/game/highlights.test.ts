import { describe, expect, it } from 'vitest'
import { simulateComputerGame } from './ai/simulation'
import type { GameEvent, GameEventPayload } from './events'
import { getHighlights } from './highlights'
import { createGame } from './rules'
import type { GameState } from './state'

const game = (events: (GameEventPayload & { actorId?: number })[], changes: Partial<GameState> = {}): GameState => {
  const base = createGame(['Ann', 'Bob'])
  return { ...base, ...changes, events: [base.events![0], ...events.map((event, index) => ({ id: index + 2, turn: 1, actorId: 0, ...event }) as GameEvent)] }
}
const move = (to: number) => ({ type: 'playerMoved', from: 0, to, steps: to, viaCard: false, passedGo: false, salary: 0 }) as const
const rent = (propertyIndex: number, amount: number, paid = amount) =>
  ({ type: 'rentPaid', propertyIndex, debtorId: 0, creditorId: 1, amount, paid, unpaid: amount - paid }) as const
const roll = (doubles: boolean) => ({ type: 'diceRolled', dice: [2, doubles ? 2 : 3] as const, total: 4, doubles, context: 'turn' }) as const

describe('highlights of a game', () => {
  it('has nothing to tell about a game that has just started or whose start is missing', () => {
    expect(getHighlights(createGame(['Ann', 'Bob']))).toEqual([])
    expect(getHighlights({ ...createGame(['Ann', 'Bob']), events: undefined })).toEqual([])
  })

  it('tells since when the winner was ahead', () => {
    const won = (worthHistory: number[][], cash: number[]) => {
      const base = createGame(['Ann', 'Bob'])
      return getHighlights({ ...base, winnerId: 1, round: worthHistory.length, worthHistory, players: base.players.map((player) => ({ ...player, cash: cash[player.id] })) })
    }
    expect(won([[1500, 1500], [1600, 1500], [1400, 1700], [1300, 1800]], [900, 2000])).toEqual([{ kind: 'leader', playerId: 1, round: 2 }])
    expect(won([[1500, 1500], [1400, 1600]], [900, 2000])).toEqual([{ kind: 'leader', playerId: 1, round: 1 }])
    // Ahead with the last payment only.
    expect(won([[1500, 1500], [1600, 1500], [1600, 1500]], [900, 2000])).toEqual([{ kind: 'leader', playerId: 1, round: 3 }])
    expect(won([[1500, 1500], [1400, 1600]], [2000, 2000])).toEqual([])
  })

  it('names the highest rent that was really paid, and the space that earned the most', () => {
    // Bankrupt over the rest.
    expect(getHighlights(game([rent(1, 700), rent(1, 700), rent(39, 1100, 400)]))).toEqual([
      { kind: 'highestRent', spaceIndex: 1, debtorId: 0, creditorId: 1, amount: 700 },
      { kind: 'bestSpace', spaceIndex: 1, rent: 1400 },
    ])
    // The rest was raised.
    const settled = { type: 'debt', action: 'settled', debtorId: 0, creditorId: 1, amount: 700, paid: 700 } as const
    expect(getHighlights(game([rent(1, 700), rent(39, 1100, 400), settled, rent(1, 700)]))[0]).toEqual({ kind: 'highestRent', spaceIndex: 39, debtorId: 0, creditorId: 1, amount: 1100 })
  })

  it('counts visits and doubles, but not what is shared or happens in every game', () => {
    expect(getHighlights(game([move(24), move(24), move(24), move(10), move(10), move(10), move(10), move(0), move(0), move(0), move(0)])))
      .toEqual([{ kind: 'mostVisited', spaceIndex: 24, visits: 3 }])
    expect(getHighlights(game([move(24), move(24)]))).toEqual([])
    expect(getHighlights(game([move(24), move(24), move(24), move(5), move(5), move(5)]))).toEqual([])
    expect(getHighlights(game([roll(true), roll(true), roll(false), roll(true)]))).toEqual([{ kind: 'doubles', playerId: 0, count: 3 }])
  })

  it('has something to tell about every whole game', () => {
    const { state } = simulateComputerGame(['Ann', 'Bob', 'Cid'], { seed: 7 })
    const highlights = getHighlights(state)
    expect(highlights.length).toBeGreaterThanOrEqual(3)
    expect(highlights[0]).toMatchObject({ kind: 'leader', playerId: state.winnerId })
  })
})
