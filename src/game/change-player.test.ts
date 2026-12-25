import { describe, expect, it } from 'vitest'
import { advanceComputerState, getComputerActorId } from './ai/driver'
import { changePlayer, isLastPerson, isNameTaken } from './change-player'
import { isEarlierMoment, readGameSave, saveGame } from './persistence'
import { createGame, rollAndMove } from './rules'

const game = createGame(['Ann', 'Bob'])
const computer = { name: 'Ann', controller: 'computer', difficulty: 'hard' } as const

describe('changing a player during the game', () => {
  it('lets a computer make the decision that waits, and a person take over again', () => {
    const deciding = rollAndMove(game, [1, 2])
    expect(deciding.phase).toBe('decision')
    const left = changePlayer(deciding, 0, computer)
    const changed = { type: 'playerChanged', actorId: 0, name: 'Ann', previousName: 'Ann', controller: 'computer', previousController: 'human' }
    expect(left).toMatchObject({ ...deciding, events: [...deciding.events!, changed], players: [{ ...deciding.players[0], controller: 'computer', difficulty: 'hard' }, deciding.players[1]] })
    expect(getComputerActorId(left)).toBe(0)
    expect(advanceComputerState(left, () => 0.5).owners).toEqual({ 3: 0 })
    expect(changePlayer(left, 0, { ...computer, controller: 'human' }).players).toEqual(deciding.players)
  })

  it('takes a new name, but never an empty or a longer one', () => {
    const rename = (name: string) => changePlayer(game, 1, { name, controller: 'human', difficulty: 'normal' }).players[1].name
    expect(rename('  Zoe ')).toBe('Zoe')
    expect(rename('   ')).toBe('Bob')
    expect(rename('x'.repeat(30))).toBe('x'.repeat(20))
  })

  it('never gives two players the same name', () => {
    expect(isNameTaken(game, 1, ' ann ')).toBe(true)
    expect(isNameTaken(game, 1, 'Bob')).toBe(false)
    expect(changePlayer(game, 1, { name: 'ANN', controller: 'human', difficulty: 'normal' })).toBe(game)
  })

  it('is a later moment of the same game, also with a new name', () => {
    const played = rollAndMove(game, [1, 2])
    const renamed = changePlayer(played, 1, { name: 'Eve', controller: 'computer', difficulty: 'easy' })
    expect(isEarlierMoment(played, renamed)).toBe(true)
    expect(isEarlierMoment(renamed, played)).toBe(false)
    expect(isEarlierMoment(played, changePlayer(played, 0, computer))).toBe(true)
  })

  it('keeps one person at the table', () => {
    const left = changePlayer(game, 0, computer)
    expect(isLastPerson(left, 1)).toBe(true)
    expect(changePlayer(left, 1, { ...computer, name: 'Bob' })).toBe(left)
  })

  it('changes nothing for a bankrupt player, a finished game or the same answers', () => {
    const bankrupt = { ...game, players: game.players.map((player) => player.id === 0 ? { ...player, bankrupt: true } : player) }
    expect(changePlayer(bankrupt, 0, computer)).toBe(bankrupt)
    const over = { ...game, phase: 'gameOver' as const }
    expect(changePlayer(over, 0, computer)).toBe(over)
    expect(changePlayer(game, 0, { name: 'Ann', controller: 'human', difficulty: 'hard' })).toBe(game)
  })

  it('is saved like any other game', () => {
    const storage = { value: null as string | null, getItem() { return this.value }, setItem(_: string, value: string) { this.value = value }, removeItem() { this.value = null } }
    const changed = changePlayer(game, 0, { ...computer, name: 'Żaneta' })
    expect(saveGame(changed, storage)).toBe(true)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { players: [{ name: 'Żaneta', controller: 'computer', difficulty: 'hard' }, { name: 'Bob' }] } })
  })
})
