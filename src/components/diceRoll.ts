import type { GameState } from '../game/state'

/** The dice faces to show and the id of the roll that produced them. */
export type DiceRoll = {
  dice: GameState['dice']
  rollId: number
}

/** The latest roll in a game state; the id changes on every roll so the dice replay their animation. */
export function getDiceRoll(game: GameState): DiceRoll {
  const rollId = [...(game.events ?? [])].reverse().find((event) => event.type === 'diceRolled')?.id ?? 0
  return { dice: game.dice, rollId }
}
