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
import { chooseComputerAction, type RandomSource } from './index'
import type { GameState } from '../state'

export type SimulationStatus = 'completed' | 'turnLimit' | 'stalled' | 'invalid'

export type SimulationOptions = {
  /** Maximum number of completed player turns before stopping. */
  maxTurns?: number
  /** Deterministic seed shared by deck shuffling and computer dice. */
  seed?: number
  editionId?: string
  /** Maximum state transitions allowed without completing a player turn. */
  maxActionsPerTurn?: number
}

export type SimulationResult = {
  status: SimulationStatus
  state: GameState
  turns: number
  actions: number
  reason: string
  standings: ReturnType<typeof calculateFinalStandings>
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
  const state = createGame(names, {\n    ...(options.seed === undefined ? {} : { seed: options.seed }),\n    ...(options.editionId === undefined ? {} : { editionId: options.editionId }),\n  })
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      controller: 'computer' as const,
      difficulty: 'medium' as const,
    })),
  }
}

function applyComputerAction(state: GameState, playerId: number, random: RandomSource): GameState {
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

/**
 * Run a deterministic computer-only game without UI dependencies. Every
 * transition is delegated to the domain rules; unchanged states are reported
 * as stalls instead of being retried indefinitely.
 */
export function simulateComputerGame(
  names: readonly string[],
  options: SimulationOptions = {},
): SimulationResult {
  const maxTurns = options.maxTurns ?? 500
  const maxActionsPerTurn = options.maxActionsPerTurn ?? 100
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

  const result = (status: SimulationStatus, reason: string): SimulationResult => ({
    status,
    state,
    turns,
    actions,
    reason,
    standings: calculateFinalStandings(state),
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
    state = applyComputerAction(state, actorId, random)
    actions += 1
    actionsInTurn += 1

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
