import {
  buy,
  canPayDebt,
  calculateFinalStandings,
  createGame,
  declareBankruptcy,
  dropOutOfAuction,
  endTurn,
  pass,
  payBail,
  payDebt,
  rejectTrade,
  rollAndMove,
  rollForDoubles,
  useJailCard,
} from '../rules'
import { advanceComputerState } from './driver'
import { getCashReserve } from './cash-reserve'
import { chooseComputerAction, type RandomSource } from './index'
import type { GameState } from '../state'

export type SimulationStatus = 'completed' | 'turnLimit' | 'stalled' | 'invalid'
export type ComputerStrategy = 'baseline' | 'stage36' | 'current'

export type SimulationOptions = {
  /** Maximum number of completed player turns before stopping. */
  maxTurns?: number
  /** Deterministic seed shared by deck shuffling and computer decisions. */
  seed?: number
  editionId?: string
  /** Maximum state transitions allowed without completing a player turn. */
  maxActionsPerTurn?: number
  /** Baseline reproduces the pre-Stage-36 pass-auctions / declare-bankruptcy policy. */
  strategy?: ComputerStrategy
}

export type BankruptcyEvent = { playerId: number; turn: number }

export type SimulationInvestmentMetrics = {
  /** Total houses and hotels added by computer players during the simulation. */
  housesBuilt: number
  hotelsBuilt: number
  /** Building inventory still present on the board when the simulation stops. */
  housesOnBoard: number
  hotelsOnBoard: number
  /** Cash spent on new houses and hotel upgrades. */
  buildingInvestment: number
  /** Mortgages removed by computer players and the cash spent to release them. */
  mortgagesRecovered: number
  unmortgageInvestment: number
  /** Reserve checks are sampled only after an investment, not during ordinary rent payments. */
  reserveChecks: number
  reserveViolations: number
  minimumReserveSurplus: number | null
}

export type SimulationResult = {
  status: SimulationStatus
  state: GameState
  turns: number
  actions: number
  reason: string
  standings: ReturnType<typeof calculateFinalStandings>
  bankruptcies: BankruptcyEvent[]
  investments: SimulationInvestmentMetrics
}

export type StrategyComparison = {
  seeds: number[]
  baseline: StrategySummary
  stage36: StrategySummary
  current: StrategySummary
}

export type StrategySummary = {
  games: number
  completedGames: number
  turnLimitedGames: number
  stalledGames: number
  invalidGames: number
  gamesWithBankruptcy: number
  totalBankruptcies: number
  averageFirstBankruptcyTurn: number | null
  medianFirstBankruptcyTurn: number | null
  gamesWithHouses: number
  gamesWithHotels: number
  totalHousesBuilt: number
  totalHotelsBuilt: number
  housesOnBoard: number
  hotelsOnBoard: number
  totalBuildingInvestment: number
  totalMortgagesRecovered: number
  totalUnmortgageInvestment: number
  reserveChecks: number
  reserveViolations: number
  minimumReserveSurplus: number | null
}

function createRandom(seed: number): RandomSource {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let mixed = value
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000
  }
}

/** Build a headless game with every seat controlled by the computer. */
export function createComputerGame(
  names: readonly string[],
  options: Pick<SimulationOptions, 'seed' | 'editionId'> = {},
): GameState {
  const state = createGame(names, {
    ...(options.seed === undefined ? {} : { seed: options.seed }),
    ...(options.editionId === undefined ? {} : { editionId: options.editionId }),
  })
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      controller: 'computer' as const,
      difficulty: 'medium' as const,
    })),
  }
}

/** Exact pre-Stage-36 policy, retained as a comparison baseline. */
function applyBaselineAction(state: GameState, playerId: number, random: RandomSource): GameState {
  switch (state.phase) {
    case 'debt':
      return canPayDebt(state) ? payDebt(state) : declareBankruptcy(state)
    case 'auction': {
      const bidderId = state.auction?.currentBidderId
      return bidderId === null || bidderId === undefined ? state : dropOutOfAuction(state, bidderId)
    }
    case 'trade':
      return state.trade ? rejectTrade(state, state.trade.recipientId) : state
    case 'roll':
    case 'jail':
    case 'decision':
    case 'endTurn': {
      const action = chooseComputerAction(state, playerId, random)
      switch (action.type) {
        case 'roll': return rollAndMove(state, action.dice)
        case 'rollForDoubles': return rollForDoubles(state, action.dice)
        case 'useJailCard': return useJailCard(state)
        case 'payBail': return payBail(state)
        case 'buy': return buy(state)
        case 'pass': return pass(state)
        case 'endTurn': return endTurn(state)
      }
    }
    case 'gameOver':
      return state
  }
}

function summarize(results: SimulationResult[]): StrategySummary {
  const firstBankruptcyTurns = results
    .map(({ bankruptcies }) => bankruptcies[0]?.turn)
    .filter((turn): turn is number => turn !== undefined)
    .sort((a, b) => a - b)
  const middle = Math.floor(firstBankruptcyTurns.length / 2)
  const median = firstBankruptcyTurns.length === 0
    ? null
    : firstBankruptcyTurns.length % 2 === 0
      ? (firstBankruptcyTurns[middle - 1] + firstBankruptcyTurns[middle]) / 2
      : firstBankruptcyTurns[middle]

  return {
    games: results.length,
    completedGames: results.filter(({ status }) => status === 'completed').length,
    turnLimitedGames: results.filter(({ status }) => status === 'turnLimit').length,
    stalledGames: results.filter(({ status }) => status === 'stalled').length,
    invalidGames: results.filter(({ status }) => status === 'invalid').length,
    gamesWithBankruptcy: firstBankruptcyTurns.length,
    totalBankruptcies: results.reduce((total, result) => total + result.bankruptcies.length, 0),
    averageFirstBankruptcyTurn: firstBankruptcyTurns.length === 0
      ? null
      : firstBankruptcyTurns.reduce((total, turn) => total + turn, 0) / firstBankruptcyTurns.length,
    medianFirstBankruptcyTurn: median,
    gamesWithHouses: results.filter(({ investments }) => investments.housesBuilt > 0).length,
    gamesWithHotels: results.filter(({ investments }) => investments.hotelsBuilt > 0).length,
    totalHousesBuilt: results.reduce((total, { investments }) => total + investments.housesBuilt, 0),
    totalHotelsBuilt: results.reduce((total, { investments }) => total + investments.hotelsBuilt, 0),
    housesOnBoard: results.reduce((total, { investments }) => total + investments.housesOnBoard, 0),
    hotelsOnBoard: results.reduce((total, { investments }) => total + investments.hotelsOnBoard, 0),
    totalBuildingInvestment: results.reduce((total, { investments }) => total + investments.buildingInvestment, 0),
    totalMortgagesRecovered: results.reduce((total, { investments }) => total + investments.mortgagesRecovered, 0),
    totalUnmortgageInvestment: results.reduce((total, { investments }) => total + investments.unmortgageInvestment, 0),
    reserveChecks: results.reduce((total, { investments }) => total + investments.reserveChecks, 0),
    reserveViolations: results.reduce((total, { investments }) => total + investments.reserveViolations, 0),
    minimumReserveSurplus: results.flatMap(({ investments }) =>
      investments.minimumReserveSurplus === null ? [] : [investments.minimumReserveSurplus],
    ).reduce<number | null>((minimum, surplus) =>
      minimum === null ? surplus : Math.min(minimum, surplus), null),
  }
}

/**
 * Run one deterministic computer-only game. The baseline option intentionally
 * reproduces the old behaviour; current delegates blocking phases to the
 * Stage-36 domain driver. The stage36 strategy disables only optional Stage-37
 * investments; current enables them. All variants start from the same seed.
 */
export function simulateComputerGame(
  names: readonly string[],
  options: SimulationOptions = {},
): SimulationResult {
  const maxTurns = options.maxTurns ?? 500
  const maxActionsPerTurn = options.maxActionsPerTurn ?? 1000
  const strategy = options.strategy ?? 'current'
  if (!Number.isInteger(maxTurns) || maxTurns < 1 ||
      !Number.isInteger(maxActionsPerTurn) || maxActionsPerTurn < 1) {
    throw new RangeError('Simulation limits must be positive integers.')
  }

  let state = createComputerGame(names, options)
  const random = createRandom(options.seed ?? 0x6d2b79f5)
  let turns = 0
  let actions = 0
  let actionsInTurn = 0
  let previousCurrent = state.current
  const investments: SimulationInvestmentMetrics = {
    housesBuilt: 0,
    hotelsBuilt: 0,
    housesOnBoard: 0,
    hotelsOnBoard: 0,
    buildingInvestment: 0,
    mortgagesRecovered: 0,
    unmortgageInvestment: 0,
    reserveChecks: 0,
    reserveViolations: 0,
    minimumReserveSurplus: null,
  }
  const bankruptcies: BankruptcyEvent[] = []
  const recordedBankruptcies = new Set<number>()

  const result = (status: SimulationStatus, reason: string): SimulationResult => ({
    status,
    state,
    turns,
    actions,
    reason,
    standings: calculateFinalStandings(state),
    bankruptcies,
    investments: {
      ...investments,
      housesOnBoard: Object.values(state.buildings).filter((level) => typeof level === 'number').reduce((total, level) => total + level, 0),
      hotelsOnBoard: Object.values(state.buildings).filter((level) => level === 'hotel').length,
    },
  })

  while (state.phase !== 'gameOver') {
    if (turns >= maxTurns) return result('turnLimit', `Reached the configured limit of ${maxTurns} turns.`)
    if (actionsInTurn >= maxActionsPerTurn) {
      return result('stalled', `No completed turn after ${maxActionsPerTurn} actions; phase=${state.phase}, currentPlayer=${state.players[state.current]?.id ?? 'none'}.`)
    }

    const actorId = state.phase === 'debt'
      ? state.debt?.debtorId
      : state.phase === 'auction'
        ? state.auction?.currentBidderId ?? undefined
        : state.phase === 'trade'
          ? state.trade?.recipientId
          : state.players[state.current]?.id
    if (actorId === undefined) {
      return result('stalled', `Phase ${state.phase} has no resolvable computer actor.`)
    }

    const before = JSON.stringify(state)
    const previousPhase = state.phase
    state = strategy === 'baseline' || state.phase === 'trade'
      ? applyBaselineAction(state, actorId, random)
      : advanceComputerState(state, random, strategy === 'current')

    if (strategy === 'current') {
      const previousBuildings = before.length ? JSON.parse(before).buildings as GameState['buildings'] : {}
      const previousMortgages = new Set(JSON.parse(before).mortgaged as number[])
      let invested = false
      for (const [rawIndex, nextLevel] of Object.entries(state.buildings)) {
        const index = Number(rawIndex)
        const previousLevel = previousBuildings[index] ?? 0
        if (nextLevel === 'hotel' && previousLevel !== 'hotel') {
          investments.hotelsBuilt += 1
          investments.buildingInvestment += Math.max(0,
            (previousPhase === 'debt' ? 0 : (state.players.find(({ id }) => id === actorId)?.cash ?? 0) -
              (JSON.parse(before).players.find((player: GameState['players'][number]) => player.id === actorId)?.cash ?? 0)) * -1,
          )
          invested = true
        } else if (typeof nextLevel === 'number' && typeof previousLevel === 'number' && nextLevel > previousLevel) {
          investments.housesBuilt += nextLevel - previousLevel
          investments.buildingInvestment += Math.max(0,
            (JSON.parse(before).players.find((player: GameState['players'][number]) => player.id === actorId)?.cash ?? 0) -
              (state.players.find(({ id }) => id === actorId)?.cash ?? 0),
          )
          invested = true
        }
      }
      const recovered = state.mortgaged.filter((index) => !previousMortgages.has(index))
      if (recovered.length > 0) {
        investments.mortgagesRecovered += recovered.length
        investments.unmortgageInvestment += Math.max(0,
          (JSON.parse(before).players.find((player: GameState['players'][number]) => player.id === actorId)?.cash ?? 0) -
            (state.players.find(({ id }) => id === actorId)?.cash ?? 0),
        )
        invested = true
      }
      if (invested) {
        const investor = state.players.find(({ id }) => id === actorId)
        if (investor && !investor.bankrupt) {
          const surplus = investor.cash - getCashReserve(state, actorId)
          investments.reserveChecks += 1
          investments.minimumReserveSurplus = investments.minimumReserveSurplus === null
            ? surplus
            : Math.min(investments.minimumReserveSurplus, surplus)
          if (surplus < 0) investments.reserveViolations += 1
        }
      }
    }
    actions += 1
    actionsInTurn += 1

    for (const player of state.players) {
      if (player.bankrupt && !recordedBankruptcies.has(player.id)) {
        recordedBankruptcies.add(player.id)
        bankruptcies.push({ playerId: player.id, turn: Math.max(1, turns + 1) })
      }
    }

    if (JSON.stringify(state) === before) {
      return result('stalled', `Domain action made no progress in phase ${previousPhase} for player ${actorId}.`)
    }

    if (state.current !== previousCurrent || (previousPhase === 'endTurn' && state.phase !== 'endTurn')) {
      turns += 1
      actionsInTurn = 0
      previousCurrent = state.current
    }
  }

  return result('completed', `Game completed after ${turns} turns and ${actions} domain actions.`)
}

/** Compare both policies on precisely the same ordered seed set. */
export function compareComputerStrategies(
  seeds: readonly number[],
  options: Omit<SimulationOptions, 'seed' | 'strategy'> = {},
): StrategyComparison {
  const names = ['CPU 1', 'CPU 2', 'CPU 3', 'CPU 4']
  const baseline: SimulationResult[] = []
  const stage36: SimulationResult[] = []
  const current: SimulationResult[] = []

  for (const seed of seeds) {
    baseline.push(simulateComputerGame(names, { ...options, seed, strategy: 'baseline' }))
    stage36.push(simulateComputerGame(names, { ...options, seed, strategy: 'stage36' }))
    current.push(simulateComputerGame(names, { ...options, seed, strategy: 'current' }))
  }

  return {
    seeds: [...seeds],
    baseline: summarize(baseline),
    stage36: summarize(stage36),
    current: summarize(current),
  }
}
