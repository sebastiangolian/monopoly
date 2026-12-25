import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import type { GameState } from '../game/state'
import { shareText } from './shareText'

const base = createGame(['Ann', 'Bob', 'Cid'])
const over: GameState = {
  ...base,
  phase: 'gameOver',
  winnerId: 1,
  round: 12,
  bankruptcyOrder: [2],
  players: base.players.map((player) => player.id === 2 ? { ...player, bankrupt: true, cash: 0, position: -1 } : { ...player, cash: player.id === 1 ? 2100 : 900 }),
}

describe('shareText', () => {
  it('names the winner, the others in order and the length of the game', () => {
    expect(shareText(over, 'en').split('\n')).toEqual(['🏆 Monopoly: Bob wins!', '1. Bob: $2,100', '2. Ann: $900', '3. Cid: Bankrupt', 'Rounds: 12'])
  })

  it('speaks the language of the game', () => {
    expect(shareText(over, 'pl')).toContain('Bob wygrywa!')
    expect(shareText(over, 'es')).toContain('Rondas: 12')
  })
})
