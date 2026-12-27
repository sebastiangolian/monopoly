import { describe, expect, it } from 'vitest'
import { clearFinishedGames, countRecords, FINISHED_GAMES_STORAGE_KEY, MAX_FINISHED_GAMES, readFinishedGames, recordFinishedGame, type FinishedGame } from './finished-games'
import { simulateComputerGame } from './ai/simulation'
import { createGame } from './rules'
import type { GameState } from './state'

function memoryStorage(initial: string | null = null) {
  let value = initial
  return { getItem: () => value, setItem: (_: string, next: string) => { value = next }, removeItem: () => { value = null } }
}

const finished = (seed: number, winnerId = 1): GameState => {
  const game = createGame(['Ann', 'Bob'], { seed })
  return { ...game, phase: 'gameOver', winnerId, round: 12, bankruptcyOrder: [1 - winnerId], players: game.players.map((player) => player.id === winnerId ? { ...player, cash: 2100 } : { ...player, cash: 0, bankrupt: true }) }
}

describe('finished games', () => {
  it('keeps the winner first, with the seat that gives the piece', () => {
    const storage = memoryStorage()
    recordFinishedGame(finished(1), 1000, storage)
    expect(readFinishedGames(storage)).toMatchObject([{ finishedAt: 1000, rounds: 12, players: [{ name: 'Bob', seat: 1, netWorth: 2100, bankrupt: false }, { name: 'Ann', seat: 0, bankrupt: true }] }])
  })

  it('keeps a chosen piece and refuses one that does not exist', () => {
    const storage = memoryStorage()
    const game = finished(1)
    recordFinishedGame({ ...game, players: game.players.map((player, seat) => ({ ...player, piece: 6 - seat })) }, 1, storage)
    expect(readFinishedGames(storage)[0].players.map(({ piece }) => piece)).toEqual([5, 6])
    expect(readFinishedGames(memoryStorage(storage.getItem()!.replace('"piece":5', '"piece":50')))).toEqual([])
  })

  it('records a game once, and only when it is over', () => {
    const storage = memoryStorage()
    recordFinishedGame(createGame(['Ann', 'Bob'], { seed: 1 }), 1, storage)
    expect(readFinishedGames(storage)).toEqual([])
    recordFinishedGame(finished(1), 1, storage)
    recordFinishedGame(finished(1), 2, storage)
    expect(readFinishedGames(storage)).toHaveLength(1)
  })

  it('keeps the newest games up to the limit', () => {
    const storage = memoryStorage()
    for (let seed = 1; seed <= MAX_FINISHED_GAMES + 3; seed++) recordFinishedGame(finished(seed), seed, storage)
    const games = readFinishedGames(storage)
    expect(games).toHaveLength(MAX_FINISHED_GAMES)
    expect(games[0].finishedAt).toBe(MAX_FINISHED_GAMES + 3)
  })

  it('leaves out entries it cannot read and survives a storage that refuses', () => {
    const good = memoryStorage()
    recordFinishedGame(finished(1), 5, good)
    const [entry] = readFinishedGames(good)
    expect(readFinishedGames(memoryStorage(JSON.stringify([{ ...entry, editionId: 'moon' }, null, entry])))).toEqual([entry])
    expect(readFinishedGames(memoryStorage('{broken'))).toEqual([])
    const full = { getItem: () => null, setItem: () => { throw new Error(FINISHED_GAMES_STORAGE_KEY) }, removeItem: () => {} }
    expect(() => recordFinishedGame(finished(1), 5, full)).not.toThrow()
  })

  it('counts the wins and forgets everything when cleared', () => {
    const storage = memoryStorage()
    recordFinishedGame(finished(1, 0), 1, storage)
    recordFinishedGame(finished(2, 1), 2, storage)
    recordFinishedGame(finished(3, 1), 3, storage)
    expect(countRecords(readFinishedGames(storage))).toEqual([{ name: 'Bob', wins: 2, games: 3 }, { name: 'Ann', wins: 1, games: 3 }])
    clearFinishedGames(storage)
    expect(readFinishedGames(storage)).toEqual([])
  })
})

describe('wins and games by name', () => {
  const game = (...names: string[]): FinishedGame => ({
    key: names.join(), finishedAt: 1, editionId: 'usa', rounds: 9,
    players: names.map((name, seat) => ({ name: name.replace('*', ''), seat, computer: name.endsWith('*'), netWorth: 100 - seat, bankrupt: false })),
  })

  it('puts the most wins first and then the fewest games, and keeps people who never won', () => {
    expect(countRecords([game('Ann', 'Bob', 'Leo*'), game('Bob', 'Ann', 'Mia*'), game('Mia*', 'Ann', 'Cid'), game('Mia*', 'Cid', 'Leo*')])).toEqual([
      { name: 'Mia', wins: 2, games: 3 }, { name: 'Bob', wins: 1, games: 2 }, { name: 'Ann', wins: 1, games: 3 }, { name: 'Cid', wins: 0, games: 2 },
    ])
  })

  it('counts a person whose place a computer took in another game', () => {
    expect(countRecords([game('Bob', 'Ann*'), game('Bob', 'Ann')])).toEqual([{ name: 'Bob', wins: 2, games: 2 }, { name: 'Ann', wins: 0, games: 2 }])
  })
})

describe('the story of a finished game', () => {
  const { state } = simulateComputerGame(['Ann', 'Bob', 'Cid'], { seed: 7 })
  const stored = (change: (entry: Record<string, unknown>) => void) => {
    const storage = memoryStorage()
    recordFinishedGame(state, 1, storage)
    const [entry] = JSON.parse(storage.getItem()!)
    change(entry)
    return readFinishedGames(memoryStorage(JSON.stringify([entry])))[0]
  }

  it('keeps the chart in seat order and what stood out', () => {
    const entry = stored(() => {})
    expect(entry.worth?.length).toBeGreaterThan(20)
    expect(entry.worth?.[0]).toEqual([1500, 1500, 1500])
    const winner = entry.players[0]
    expect(entry.worth?.at(-1)?.[winner.seat]).toBe(winner.netWorth)
    expect(entry.highlights?.[0]).toMatchObject({ kind: 'leader', playerId: winner.seat })
  })

  it('stays in the list when its chart or highlights cannot be read', () => {
    expect(stored((entry) => { (entry.worth as number[][])[3] = [1, 2] })).toMatchObject({ rounds: state.round, highlights: expect.any(Array) })
    expect(stored((entry) => { (entry.worth as number[][])[3] = [1, 2] }).worth).toBeUndefined()
    for (const broken of [[{ kind: 'leader', playerId: 9, round: 1 }], [{ kind: 'bestSpace', spaceIndex: 40, rent: 5 }], [{ kind: 'moon' }], 'none', [null]]) {
      const entry = stored((value) => { value.highlights = broken })
      expect(entry.players).toHaveLength(3)
      expect(entry.highlights).toBeUndefined()
      expect(entry.worth).toBeDefined()
    }
    // A game from before the charts were kept.
    expect(stored((entry) => { delete entry.worth; delete entry.highlights })).toMatchObject({ rounds: state.round })
  })

  it('gives way when the storage is full: who won matters more', () => {
    let value: string | null = null
    const small = { getItem: () => value, setItem: (_: string, next: string) => { if (next.length > 700) throw new Error('full'); value = next }, removeItem: () => {} }
    recordFinishedGame(state, 1, small)
    const [entry] = readFinishedGames(small)
    expect(entry.players).toHaveLength(3)
    expect(entry.worth).toBeUndefined()
  })
})
