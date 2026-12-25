import { describe, expect, it } from 'vitest'
import { getEdition } from '../../editions'
import { compareComputerStrategies, createComputerGame, simulateComputerGame } from './simulation'

const PLAYER_COUNT = 4
const GAME_COUNT = 20
const TURN_LIMIT = 200
const SEEDS = Array.from({ length: GAME_COUNT }, (_, index) => index + 1)

function expectValidGameState(state: ReturnType<typeof simulateComputerGame>['state']) {
  const playerIds = new Set(state.players.map((player) => player.id))
  const boardSize = getEdition(state.editionId).spaces.length

  expect(state.players).toHaveLength(PLAYER_COUNT)
  expect(state.current).toBeGreaterThanOrEqual(0)
  expect(state.current).toBeLessThan(state.players.length)
  expect(playerIds.size).toBe(state.players.length)

  for (const player of state.players) {
    expect(Number.isSafeInteger(player.cash)).toBe(true)
    expect(player.cash).toBeGreaterThanOrEqual(0)
    expect(Number.isInteger(player.position)).toBe(true)
    if (player.bankrupt) {
      expect(player.position).toBe(-1)
    } else {
      expect(player.position).toBeGreaterThanOrEqual(0)
      expect(player.position).toBeLessThan(boardSize)
    }
    expect(['human', 'computer']).toContain(player.controller)
  }

  for (const [rawIndex, ownerId] of Object.entries(state.owners)) {
    const index = Number(rawIndex)
    expect(Number.isInteger(index)).toBe(true)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(index).toBeLessThan(boardSize)
    expect(playerIds.has(ownerId)).toBe(true)
  }

  for (const [rawIndex, level] of Object.entries(state.buildings)) {
    const index = Number(rawIndex)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(index).toBeLessThan(boardSize)
    expect(state.owners[index]).toBeDefined()
    expect([1, 2, 3, 4, 'hotel']).toContain(level)
  }

  for (const index of state.mortgaged) {
    expect(state.owners[index]).toBeDefined()
    expect(index).toBeGreaterThanOrEqual(0)
    expect(index).toBeLessThan(boardSize)
  }

  if (state.debt) {
    expect(playerIds.has(state.debt.debtorId)).toBe(true)
    expect(state.players.find((player) => player.id === state.debt?.debtorId)?.bankrupt).toBe(false)
    expect(Number.isSafeInteger(state.debt.amount)).toBe(true)
    expect(state.debt.amount).toBeGreaterThan(0)
    expect(state.phase).toBe('debt')
  }

  for (const payment of state.pendingPayments) {
    expect(playerIds.has(payment.debtorId)).toBe(true)
    expect(Number.isSafeInteger(payment.amount)).toBe(true)
    expect(payment.amount).toBeGreaterThanOrEqual(0)
    if (payment.creditorId !== null) expect(playerIds.has(payment.creditorId)).toBe(true)
  }

  if (state.auction) {
    expect(state.phase).toBe('auction')
    expect(state.auction.propertyIndex).toBeGreaterThanOrEqual(0)
    expect(state.auction.propertyIndex).toBeLessThan(boardSize)
    expect(state.auction.participants.length).toBeGreaterThan(0)
    expect(state.auction.participants.every(({ playerId }) => playerIds.has(playerId))).toBe(true)
    if (state.auction.currentBidderId !== null) {
      expect(playerIds.has(state.auction.currentBidderId)).toBe(true)
      expect(state.auction.participants.some(({ playerId, status }) =>
        playerId === state.auction?.currentBidderId && status === 'active',
      )).toBe(true)
    }
  }

  if (state.phase === 'gameOver') {
    expect(state.winnerId).not.toBeNull()
    expect(playerIds.has(state.winnerId!)).toBe(true)
    expect(state.players.find((player) => player.id === state.winnerId)?.bankrupt).toBe(false)
    expect(state.debt).toBeNull()
    expect(state.auction).toBeNull()
    expect(state.trade).toBeNull()
  } else {
    expect(state.winnerId).toBeNull()
  }

  expect(state.players.filter((player) => !player.bankrupt).length).toBeGreaterThan(0)
}

describe('computer-only game simulation', () => {
  it('develops a newly completed group through houses and hotels in seeded bot-game scenarios', () => {
    const names = ['CPU 1', 'CPU 2', 'CPU 3', 'CPU 4']
    for (const seed of Array.from({ length: 10 }, (_, index) => index + 1)) {
      const initial = createComputerGame(names, { seed })
      const edition = getEdition(initial.editionId)
      const group = Object.values(edition.colourGroups).find((indexes) => indexes.length === 2)
      if (!group) throw new Error('Expected a two-street colour group.')
      const indexes = group.map((id) => edition.spaces.findIndex((entry) => entry.id === id))
      const opponentPosition = (indexes[0] - 7 + edition.spaces.length) % edition.spaces.length
      const startingState = {
        ...initial,
        owners: Object.fromEntries(indexes.map((index) => [index, 0])),
        buildings: {},
        players: initial.players.map((player) => player.id === 0
          ? { ...player, cash: 3000, position: 0 }
          : { ...player, position: opponentPosition }),
        current: 0,
        phase: 'endTurn' as const,
      }
      const result = simulateComputerGame(names, {
        seed,
        maxTurns: 1,
        strategy: 'current',
        initialState: startingState,
      })

      expect(['completed', 'turnLimit'], `seed ${seed}: ${result.reason}`).toContain(result.status)
      expect(result.investments.housesBuilt).toBeGreaterThanOrEqual(8)
      expect(result.investments.hotelsBuilt).toBeGreaterThan(0)
      expect(result.investments.reserveViolations).toBe(0)
    }
  }, 120_000)

  it('finishes or reaches the turn limit in 20 seeded four-player games without invalid or stalled states', () => {
    const outcomes = new Map<string, number>()

    for (const seed of SEEDS) {
      const result = simulateComputerGame(
        ['CPU 1', 'CPU 2', 'CPU 3', 'CPU 4'],
        { seed, maxTurns: TURN_LIMIT },
      )

      expect(['completed', 'turnLimit'], `seed ${seed}: ${result.reason}`).toContain(result.status)
      expect(result.turns).toBeLessThanOrEqual(TURN_LIMIT)
      expect(result.actions).toBeGreaterThan(0)
      expect(result.reason.length).toBeGreaterThan(0)
      expectValidGameState(result.state)
      expect(result.bankruptcies.every(({ playerId, turn }) =>
        result.state.players.some((player) => player.id === playerId && player.bankrupt) &&
        turn >= 1 && turn <= Math.max(1, result.turns + 1),
      )).toBe(true)

      if (result.status === 'completed') {
        expect(result.state.phase).toBe('gameOver')
        expect(result.state.winnerId).not.toBeNull()
      } else {
        expect(result.state.phase).not.toBe('gameOver')
        expect(result.state.winnerId).toBeNull()
      }

      outcomes.set(result.status, (outcomes.get(result.status) ?? 0) + 1)
    }

    expect((outcomes.get('completed') ?? 0) + (outcomes.get('turnLimit') ?? 0)).toBe(GAME_COUNT)
  }, 240_000)

  it('brings most four-player games to an end, because computers trade with each other', () => {
    const results = SEEDS.slice(0, 10).map((seed) => simulateComputerGame(['CPU 1', 'CPU 2', 'CPU 3', 'CPU 4'], { seed, maxTurns: 600 }))
    expect(results.filter(({ status }) => status === 'completed').length).toBeGreaterThanOrEqual(8)
  }, 60_000)

  it('replays a seed to the exact same final state and diagnostics', () => {
    const names = ['CPU 1', 'CPU 2', 'CPU 3', 'CPU 4']
    const first = simulateComputerGame(names, { seed: 35, maxTurns: 250 })
    const second = simulateComputerGame(names, { seed: 35, maxTurns: 250 })

    expect(second).toEqual(first)
  }, 30_000)

  it('compares baseline and Stage-36 policies over identical seeds deterministically', () => {
    const seeds = SEEDS
    const first = compareComputerStrategies(seeds, { maxTurns: TURN_LIMIT })
    const second = compareComputerStrategies(seeds, { maxTurns: TURN_LIMIT })

    expect(second).toEqual(first)
    console.info('[Stage 36 strategy comparison]', JSON.stringify({
      seeds: first.seeds,
      baseline: first.baseline,
      stage36: first.stage36,
      current: first.current,
      bankruptcyReduction: first.baseline.totalBankruptcies - first.current.totalBankruptcies,
      gamesWithBankruptcyReduction: first.baseline.gamesWithBankruptcy - first.current.gamesWithBankruptcy,
      investments: {
        baseline: {
          housesBuilt: first.baseline.totalHousesBuilt,
          hotelsBuilt: first.baseline.totalHotelsBuilt,
          buildingInvestment: first.baseline.totalBuildingInvestment,
          mortgagesRecovered: first.baseline.totalMortgagesRecovered,
          unmortgageInvestment: first.baseline.totalUnmortgageInvestment,
          reserveChecks: first.baseline.reserveChecks,
          reserveViolations: first.baseline.reserveViolations,
        },
        stage36: {
          gamesWithHouses: first.stage36.gamesWithHouses,
          gamesWithHotels: first.stage36.gamesWithHotels,
          housesBuilt: first.stage36.totalHousesBuilt,
          hotelsBuilt: first.stage36.totalHotelsBuilt,
          buildingInvestment: first.stage36.totalBuildingInvestment,
          mortgagesRecovered: first.stage36.totalMortgagesRecovered,
          unmortgageInvestment: first.stage36.totalUnmortgageInvestment,
          reserveChecks: first.stage36.reserveChecks,
          reserveViolations: first.stage36.reserveViolations,
        },
        current: {
          gamesWithHouses: first.current.gamesWithHouses,
          gamesWithHotels: first.current.gamesWithHotels,
          housesBuilt: first.current.totalHousesBuilt,
          hotelsBuilt: first.current.totalHotelsBuilt,
          housesOnBoard: first.current.housesOnBoard,
          hotelsOnBoard: first.current.hotelsOnBoard,
          buildingInvestment: first.current.totalBuildingInvestment,
          mortgagesRecovered: first.current.totalMortgagesRecovered,
          unmortgageInvestment: first.current.totalUnmortgageInvestment,
          reserveChecks: first.current.reserveChecks,
          reserveViolations: first.current.reserveViolations,
          minimumReserveSurplus: first.current.minimumReserveSurplus,
        },
      },
    }))
    expect(first.baseline.games).toBe(seeds.length)
    expect(first.stage36.games).toBe(seeds.length)
    expect(first.current.games).toBe(seeds.length)
    for (const summary of [first.baseline, first.stage36, first.current]) {
      expect(summary.completedGames + summary.turnLimitedGames).toBe(summary.games)
      expect(summary.stalledGames).toBe(0)
      expect(summary.invalidGames).toBe(0)
      expect(summary.reserveViolations).toBe(0)
      expect(summary.totalHousesBuilt).toBeGreaterThanOrEqual(0)
      expect(summary.totalHotelsBuilt).toBeGreaterThanOrEqual(0)
      expect(summary.totalBuildingInvestment).toBeGreaterThanOrEqual(0)
      expect(summary.totalMortgagesRecovered).toBeGreaterThanOrEqual(0)
      expect(summary.totalUnmortgageInvestment).toBeGreaterThanOrEqual(0)
    }
    expect(first.current.stalledGames).toBeLessThanOrEqual(first.stage36.stalledGames)
    expect(first.current.invalidGames).toBeLessThanOrEqual(first.stage36.invalidGames)
    expect(first.current.gamesWithHouses).toBeGreaterThan(0)
    // Bankruptcy totals are reported as game outcomes: developed groups can
    // legitimately bankrupt opponents, while stalls, invalid states and
    // reserve violations indicate AI instability.
    expect(first.baseline.averageFirstBankruptcyTurn === null ||
      first.baseline.averageFirstBankruptcyTurn > 0).toBe(true)
    expect(first.current.averageFirstBankruptcyTurn === null ||
      first.current.averageFirstBankruptcyTurn > 0).toBe(true)
  }, 360_000)

  it('keeps the legacy policy selectable for regression comparisons', () => {
    const result = simulateComputerGame(
      ['CPU 1', 'CPU 2', 'CPU 3', 'CPU 4'],
      { seed: 107, maxTurns: 100, strategy: 'baseline' },
    )

    expect(['completed', 'turnLimit']).toContain(result.status)
    expectValidGameState(result.state)
  }, 120_000)
})


describe('seeded computer difficulty balance benchmark', () => {
  it('compares Easy, Normal and Hard in 300 seat-balanced head-to-head games', () => {
    const difficulties = ['easy', 'normal', 'hard'] as const;
    const pairings = [
      ['easy', 'normal'],
      ['normal', 'hard'],
      ['easy', 'hard'],
    ] as const;
    const wins = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    const games = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    const completedByDifficulty = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    const bankruptciesByDifficulty = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    const finalCashByDifficulty = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    const propertiesByDifficulty = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    const buildingsByDifficulty = Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0])) as Record<typeof difficulties[number], number>;
    let completedGames = 0;
    let turnLimitedGames = 0;

    // 50 seeds × 3 pairings × 2 seat orders = 300 games. Each pair gets
    // identical seeds and initial game states, with player IDs swapped.
    for (const [firstDifficulty, secondDifficulty] of pairings) {
      for (let seed = 1; seed <= 50; seed += 1) {
        for (const swapped of [false, true]) {
          const names = ['CPU 1', 'CPU 2'];
          const initial = createComputerGame(names, { seed });
          const assigned = swapped
            ? [secondDifficulty, firstDifficulty]
            : [firstDifficulty, secondDifficulty];
          const initialState = {
            ...initial,
            players: initial.players.map((player, index) => ({
              ...player,
              difficulty: assigned[index],
            })),
          };
          const result = simulateComputerGame(names, {
            seed,
            maxTurns: 1500,
            initialState,
          });

          if (result.status === 'completed') {
            completedGames += 1;
            for (const player of result.state.players) {
              const difficulty = player.difficulty;
              if (difficulty !== 'easy' && difficulty !== 'normal' && difficulty !== 'hard') continue;
              completedByDifficulty[difficulty] += 1;
              bankruptciesByDifficulty[difficulty] += Number(player.bankrupt);
              finalCashByDifficulty[difficulty] += player.cash;
              propertiesByDifficulty[difficulty] += Object.values(result.state.owners)
                .filter((ownerId) => ownerId === player.id).length;
              buildingsByDifficulty[difficulty] += Object.entries(result.state.buildings)
                .filter(([index]) => result.state.owners[Number(index)] === player.id).length;
            }
            const winner = result.state.players.find(({ id }) => id === result.state.winnerId);
            if (winner?.difficulty === 'easy' || winner?.difficulty === 'normal' || winner?.difficulty === 'hard') {
              wins[winner.difficulty] += 1;
            }
          } else if (result.status === 'turnLimit') {
            turnLimitedGames += 1;
          } else {
            throw new Error(`Difficulty benchmark seed ${seed} failed: ${result.reason}`);
          }
          for (const difficulty of assigned) games[difficulty] += 1;
        }
      }
    }

    const report = {
      totalGames: completedGames + turnLimitedGames,
      completedGames,
      turnLimitedGames,
      wins,
      winRates: Object.fromEntries(difficulties.map((difficulty) => [
        difficulty,
        Number((wins[difficulty] / completedByDifficulty[difficulty] * 100).toFixed(1)),
      ])),
      games,
      completedByDifficulty,
      diagnostics: Object.fromEntries(difficulties.map((difficulty) => [
        difficulty,
        {
          bankruptcies: bankruptciesByDifficulty[difficulty],
          averageFinalCash: Number((finalCashByDifficulty[difficulty] / completedByDifficulty[difficulty]).toFixed(1)),
          averageProperties: Number((propertiesByDifficulty[difficulty] / completedByDifficulty[difficulty]).toFixed(1)),
          averageBuildings: Number((buildingsByDifficulty[difficulty] / completedByDifficulty[difficulty]).toFixed(1)),
        },
      ])),
    };
    console.info('[Stage 39 difficulty benchmark]', JSON.stringify(report));
    expect(report.totalGames).toBe(300);
    expect(completedGames).toBeGreaterThan(0);
    expect(wins.hard).toBeGreaterThan(wins.easy);
    expect(wins.normal).toBeGreaterThan(wins.easy);
    expect(wins.hard).toBeGreaterThan(wins.normal);
  }, 600_000);
});


describe('Stage 41 computer-vs-computer regression', () => {
  it('keeps the headless all-computer game advancing through the shared game state machine', () => {
    const initial = createComputerGame(['CPU Alpha', 'CPU Beta'], { seed: 4109 })
    expect(initial.players.every((player) => player.controller === 'computer')).toBe(true)

    const result = simulateComputerGame(['CPU Alpha', 'CPU Beta'], {
      seed: 4109,
      maxTurns: 30,
      maxActionsPerTurn: 250,
      initialState: initial,
    })

    expect(['completed', 'turnLimit']).toContain(result.status)
    expect(result.actions).toBeGreaterThan(0)
    expect(result.turns).toBeLessThanOrEqual(30)
    expect(result.reason).not.toContain('stalled')
    expect(result.state.players.every((player) => player.controller === 'computer')).toBe(true)
    expect(result.state.events?.length).toBeGreaterThan(0)
    expect(result.state.players.every((player) => Number.isSafeInteger(player.cash) && player.cash >= 0)).toBe(true)
  }, 30_000)
})
