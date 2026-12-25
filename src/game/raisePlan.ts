import { chooseDebtLiquidationAction } from './ai/debt-strategy'
import { canPayDebt, mortgageProperty, sellBuilding, sellColour } from './rules'
import type { GameState } from './state'

type Step = { type: 'mortgageProperty' | 'sellBuilding' | 'sellColour'; propertyIndex: number; amount: number; spaces: number[] }

export type RaisePlan = {
  /** `spaces` names what a step changes: with the sale of a whole colour, all its streets with buildings. */
  steps: Step[]
  /** What the steps bring in together. */
  raised: number
  /** False when even everything the player has does not pay the debt. */
  enough: boolean
}

const RULES = { mortgageProperty, sellBuilding, sellColour }

/**
 * What a hard computer would mortgage and sell in the place of the person who owes money: single spaces first, whole
 * colours and buildings last, and nothing more than the debt needs. Null when nobody has to raise money.
 */
export function getRaisePlan(game: GameState): RaisePlan | null {
  const debtor = game.players.find(({ id }) => id === game.debt?.debtorId)
  if (game.phase !== 'debt' || !game.debt || !debtor || debtor.controller === 'computer' || canPayDebt(game)) return null
  // The log is of no use here, and a long one would be copied with every step.
  let state: GameState = {
    ...game,
    events: [],
    players: game.players.map((player) => player === debtor ? { ...player, controller: 'computer', difficulty: 'hard' } : player),
  }
  const cash = () => state.players.find(({ id }) => id === debtor.id)!.cash
  const steps: Step[] = []
  while (!canPayDebt(state)) {
    const action = chooseDebtLiquidationAction(state, debtor.id)
    if (action.type === 'none') break
    const [before, buildings] = [cash(), state.buildings]
    state = RULES[action.type](state, action.propertyIndex)
    steps.push({
      ...action, amount: cash() - before,
      spaces: action.type === 'sellColour' ? Object.keys(buildings).map(Number).filter((index) => !Object.hasOwn(state.buildings, index)) : [action.propertyIndex],
    })
  }
  const enough = canPayDebt(state)
  let spare = cash() - game.debt.amount
  // A later, larger mortgage may have made an earlier one needless; the most painful are spared first.
  const needed = enough ? [...steps].reverse().filter((step) => {
    if (step.type !== 'mortgageProperty' || step.amount > spare) return true
    spare -= step.amount
    return false
  }).reverse() : steps
  return { steps: needed, raised: needed.reduce((sum, { amount }) => sum + amount, 0), enough }
}

/** Mortgages and sells all of it. */
export function carryOut(game: GameState, { steps }: RaisePlan): GameState {
  return steps.reduce((state, { type, propertyIndex }) => RULES[type](state, propertyIndex), game)
}
