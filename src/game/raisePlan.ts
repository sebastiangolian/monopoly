import { chooseDebtLiquidationAction } from './ai/debt-strategy'
import { getEdition } from '../editions'
import { canPayDebt, getDecisionCost, missingMoney, mortgageProperty, sellBuilding, sellColour } from './rules'
import type { GameState } from './state'

type Step = { type: 'mortgageProperty' | 'sellBuilding' | 'sellColour'; propertyIndex: number; amount: number; spaces: number[] }

export type RaisePlan = {
  /** `spaces` names what a step changes: with the sale of a whole colour, all its streets with buildings. */
  steps: Step[]
  /** What the steps bring in together. */
  raised: number
  /** False when even everything the player has does not pay the sum. */
  enough: boolean
}

const RULES = { mortgageProperty, sellBuilding, sellColour }

/** A sheet is drawn many times for the same moment of a game. */
const plans = new WeakMap<GameState, RaisePlan | null>()

/**
 * What a hard computer would mortgage and sell in the place of the person who owes money, or lacks it for a purchase or
 * bail: single spaces first, whole colours and buildings last, and nothing more than is needed. Null when nobody has to
 * raise money.
 */
export function getRaisePlan(game: GameState): RaisePlan | null {
  if (!plans.has(game)) plans.set(game, makePlan(game))
  return plans.get(game)!
}

function makePlan(game: GameState): RaisePlan | null {
  if (game.phase === 'debt') return planFor(game)
  if (missingMoney(game) === null) return null
  // A price or bail is raised like a debt to the bank.
  const player = game.players[game.current]
  const asDebt: GameState = { ...game, phase: 'debt', debt: { debtorId: player.id, creditorId: null, amount: getDecisionCost(game)! } }
  if (game.phase !== 'decision') return planFor(asDebt)
  // The others of a colour that the player can still complete are kept, if possible: a mortgage there would stand in the
  // way of building.
  const { spaces } = getEdition(game.editionId)
  const groupOf = (index: number) => { const { space } = spaces[index]; return space.type === 'property' ? space.group : null }
  const group = groupOf(player.position)
  const lost = Object.entries(game.owners).some(([index, owner]) => group !== null && groupOf(Number(index)) === group && owner !== player.id)
  if (group === null || lost) return planFor(asDebt)
  const others = Object.fromEntries(Object.entries(game.owners).filter(([index]) => groupOf(Number(index)) !== group))
  const plan = planFor({ ...asDebt, owners: others })
  return plan?.enough ? plan : planFor(asDebt)
}

type Action = Pick<Step, 'type' | 'propertyIndex'>

/** Carries out one action after the other; null when the rules refuse one of them. */
function replay(start: GameState, debtorId: number, actions: readonly Action[]): { state: GameState; steps: Step[] } | null {
  const cashOf = (state: GameState) => state.players.find(({ id }) => id === debtorId)!.cash
  const steps: Step[] = []
  let state = start
  for (const { type, propertyIndex } of actions) {
    const next = RULES[type](state, propertyIndex)
    if (next === state) return null
    const spaces = type === 'sellColour' ? Object.keys(state.buildings).map(Number).filter((index) => !Object.hasOwn(next.buildings, index)) : [propertyIndex]
    steps.push({ type, propertyIndex, spaces, amount: cashOf(next) - cashOf(state) })
    state = next
  }
  return { state, steps }
}

function planFor(game: GameState): RaisePlan | null {
  const debtor = game.players.find(({ id }) => id === game.debt?.debtorId)
  if (!game.debt || !debtor || debtor.controller === 'computer' || canPayDebt(game)) return null
  // The log is of no use here, and a long one would be copied with every step.
  const start: GameState = {
    ...game,
    events: [],
    players: game.players.map((player) => player === debtor ? { ...player, controller: 'computer', difficulty: 'hard' } : player),
  }
  let state = start
  let actions: Action[] = []
  while (!canPayDebt(state)) {
    const action = chooseDebtLiquidationAction(state, debtor.id)
    if (action.type === 'none') break
    actions.push(action)
    state = RULES[action.type](state, action.propertyIndex)
  }
  const enough = canPayDebt(state)
  // A later step that brings in more may have made an earlier one needless; the most painful are spared first.
  let { steps } = replay(start, debtor.id, actions)!
  if (enough) for (const action of [...actions].reverse()) {
    const spare = debtor.cash + steps.reduce((sum, { amount }) => sum + amount, 0) - game.debt.amount
    // Only a step that brings in no more than what is left over can be needless, or one before the sale of a whole colour.
    const amount = steps[actions.indexOf(action)].amount
    if (amount > spare && !actions.some(({ type }) => type === 'sellColour')) continue
    const rest = actions.filter((other) => other !== action)
    const result = replay(start, debtor.id, rest)
    if (!result || !canPayDebt(result.state)) continue
    actions = rest
    steps = result.steps
  }
  return { steps, raised: steps.reduce((sum, { amount }) => sum + amount, 0), enough }
}

/** Mortgages and sells all of it. */
export function carryOut(game: GameState, { steps }: RaisePlan): GameState {
  return steps.reduce((state, { type, propertyIndex }) => RULES[type](state, propertyIndex), game)
}
