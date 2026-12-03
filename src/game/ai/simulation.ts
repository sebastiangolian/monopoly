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
import { chooseComputerAction, type RandomSource } from './index'
import type { GameState } from '../state'

export type SimulationStatus = 'completed' | 'turnLimit' | 'stalled' | 'invalid'
export type ComputerStrategy = 'baseline' | 'current'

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

export type SimulationResult = {
  status: SimulationStatus
  state: GameState
  turns: number
  actions: number
  reason: string
  standings: ReturnType<typeof calculateFinalStandings>
  bankruptcies: BankruptcyEvent[]
}

export type StrategyComparison = {
  seeds: number[]
  baseline: StrategySummary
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
  }
}

/**
 * Run one deterministic computer-only game. The baseline option intentionally
 * reproduces the old behaviour; current delegates blocking phases to the
 * Stage-36 domain driver. Both variants start from the same seeded game.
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
      : advanceComputerState(state, random)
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
  const current: SimulationResult[] = []

  for (const seed of seeds) {
    baseline.push(simulateComputerGame(names, { ...options, seed, strategy: 'baseline' }))
    current.push(simulateComputerGame(names, { ...options, seed, strategy: 'current' }))
  }

  return {
    seeds: [...seeds],
    baseline: summarize(baseline),
    current: summarize(current),
  }
}
