import { describe, expect, it } from 'vitest'
import { describeGameEvent } from '../components/GameLog'
import { SPACES } from '../board/spaces'
import { chooseComputerAction } from './ai'
import type { HouseRule } from './houseRules'
import { describeHouseRule } from '../i18n/houseRules'
import { getAdvice } from './advice'
import { createComputerGame, simulateComputerGame } from './ai/simulation'
import { readGameSave, saveGame, validateGameState } from './persistence'
import { buy, chargePayment, createGame, declareBankruptcy, endTurn, pass, payBail, payDebt, rollAndMove, rollForDoubles } from './rules'
import type { GameState, Player } from './state'

const PARKING = 20
const game = (houseRules: HouseRule[], me: Partial<Player> = {}, change: Partial<GameState> = {}): GameState => {
  const base = createGame(['Ann', 'Bob'], { houseRules })
  return { ...base, players: base.players.map((player) => player.id === 0 ? { ...player, ...me } : player), ...change }
}

describe('the pot on Free Parking', () => {
  it('collects taxes, card payments and bail, and pays them to whoever lands there', () => {
    const taxed = rollAndMove(game(['parkingPot']), [1, 3])
    expect(taxed.parkingPot).toBe(200)
    const paidCard = chargePayment(taxed, 0, null, 50, 'card')
    expect(paidCard.parkingPot).toBe(250)
    const bailed = payBail({ ...paidCard, phase: 'jail', players: paidCard.players.map((player) => ({ ...player, inJail: player.id === 0 })) })
    expect(bailed.parkingPot).toBe(300)

    const near = { ...bailed, players: bailed.players.map((player) => player.id === 0 ? { ...player, position: PARKING - 3 } : player) }
    const landed = rollAndMove(near, [1, 2])
    expect(landed.players[0].cash).toBe(near.players[0].cash + 300)
    expect(landed.parkingPot).toBe(0)
    expect(landed.events!.at(-1)).toMatchObject({ type: 'cashCollected', reason: 'parking', amount: 300, actorId: 0 })
    expect(landed.phase).toBe('endTurn')
  })

  it('gets a debt to the bank in full once it is settled, but never counts it twice', () => {
    const short = rollAndMove(game(['parkingPot'], { cash: 120 }), [1, 3])
    expect(short).toMatchObject({ phase: 'debt', parkingPot: 120 })
    const settled = payDebt({ ...short, players: short.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player) })
    expect(settled.parkingPot).toBe(200)

    const third = rollForDoubles(game(['parkingPot'], { inJail: true, jailAttempts: 2, position: 10 }, { phase: 'jail' }), [1, 3])
    expect(third.parkingPot).toBe(50)
  })

  it('takes nothing that players pay each other', () => {
    const rent = rollAndMove(game(['parkingPot'], {}, { owners: { 5: 1 } }), [2, 3])
    expect(rent.players[0].cash).toBe(1475)
    expect(rent.parkingPot).toBeUndefined()
  })

  it('does not exist in a game with the classic rules', () => {
    const taxed = rollAndMove(game([]), [1, 3])
    expect(taxed.parkingPot).toBeUndefined()
    const landed = rollAndMove({ ...taxed, phase: 'roll', players: taxed.players.map((player) => ({ ...player, position: PARKING - 3 })) }, [1, 2])
    expect(landed.players[0].cash).toBe(1300)
  })
})

describe('double pay on GO', () => {
  it.each([[[2, 3], 400], [[2, 4], 200]] as const)('a roll of %j pays %i', (dice, salary) => {
    const moved = rollAndMove(game(['doubleSalary'], { position: 35 }), dice)
    expect(moved.events!.find((event) => event.type === 'playerMoved')).toMatchObject({ salary })
  })

  it('pays once without the rule', () => {
    expect(rollAndMove(game([], { position: 35 }), [2, 3]).players[0].cash).toBe(1700)
  })
})

describe('no auctions', () => {
  it('leaves a space with the bank when a player passes', () => {
    const passed = pass(rollAndMove(game(['noAuctions']), [1, 2]))
    expect(passed).toMatchObject({ phase: 'endTurn', auction: null, owners: {} })
    expect(passed.events!.at(-1)).toMatchObject({ type: 'purchaseDeclined', propertyIndex: 3 })
    expect(endTurn(passed).current).toBe(1)
  })

  it('keeps the extra roll of a double', () => {
    expect(pass(rollAndMove(game(['noAuctions']), [3, 3])).phase).toBe('roll')
  })

  it('goes on when the player cannot afford the space', () => {
    const poor = rollAndMove(game(['noAuctions'], { cash: 30 }), [1, 2])
    expect(poor).toMatchObject({ phase: 'endTurn', auction: null, owners: {} })
    expect(buy(poor)).toBe(poor)
  })

  it('says that the cash was too low, not that the player declined', () => {
    const last = (state: GameState) => describeGameEvent(state.events!.at(-1)!, state, 'en')
    expect(last(rollAndMove(game(['noAuctions'], { cash: 30 }), [1, 2]))).toBe('Ann cannot afford Baltic Avenue.')
    expect(last(pass(rollAndMove(game(['noAuctions']), [1, 2])))).toBe('Ann declined to buy Baltic Avenue.')
  })

  it.each([[[], 'pass'], [['noAuctions'], 'buy']] as [HouseRule[], string][])('with %j a computer that lacks one street of a colour and has little cash decides to %s', (rules, type) => {
    const state = rollAndMove(game(rules, { cash: 300, controller: 'computer', difficulty: 'normal' }, { owners: { 1: 0 } }), [1, 2])
    expect(chooseComputerAction(state, 0, () => 0.5)).toEqual({ type })
  })

  it('returns the spaces of a bankrupt player to the bank without a mortgage', () => {
    const three = createGame(['Ann', 'Bob', 'Cid'], { houseRules: ['noAuctions'] })
    const broke = rollAndMove({ ...three, players: three.players.map((player) => player.id === 0 ? { ...player, cash: 10 } : player), owners: { 1: 0, 5: 0, 6: 1 }, mortgaged: [5, 6] }, [1, 3])
    const after = declareBankruptcy(broke)
    expect(after).toMatchObject({ phase: 'roll', current: 1, auction: null, bankAuctionQueue: null, owners: { 6: 1 }, mortgaged: [6] })
  })
})

it('keeps the rules and the pot in the saved game', () => {
  let stored: string | null = null
  const storage = { getItem: () => stored, setItem: (_: string, value: string) => { stored = value }, removeItem: () => { stored = null } }
  const taxed = rollAndMove(game(['parkingPot', 'noAuctions']), [1, 3])
  saveGame(taxed, storage)
  expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { houseRules: ['parkingPot', 'noAuctions'], parkingPot: 200 } })
  stored = stored!.replace('"noAuctions"', '"fastDie"')
  expect(readGameSave(storage).status).toBe('invalid')
  expect(SPACES[PARKING].name).toBe('Free Parking')
})

it('calls the first corner what the board of the edition does', () => {
  expect(describeHouseRule('doubleSalary', 'usa', 'pl').title).toBe('Podwójna wypłata na GO')
  expect(describeHouseRule('doubleSalary', 'poland', 'pl')).toEqual({ title: 'Podwójna wypłata na START', text: 'Rzut, który kończy się dokładnie na polu START, daje dwie wypłaty.' })
})

describe('spaces from the start', () => {
  const groups = SPACES.reduce<Record<string, number[]>>((all, space, index) => {
    const group = space.type === 'property' ? space.group : space.type === 'railroad' || space.type === 'utility' ? space.type : null
    return group ? { ...all, [group]: [...(all[group] ?? []), index] } : all
  }, {})

  it('gives everyone four spaces for free, never a whole group', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const dealt = createGame(['Ann', 'Bob', 'Cid', 'Dan'].slice(0, 2 + seed % 3), { seed, houseRules: ['dealtSpaces'] })
      for (const { id, cash } of dealt.players) {
        expect(Object.values(dealt.owners).filter((owner) => owner === id)).toHaveLength(4)
        expect(cash).toBe(1500)
        expect(Object.values(groups).some((indexes) => indexes.every((index) => dealt.owners[index] === id))).toBe(false)
      }
    }
  })

  it('deals differently in every game and tells about it in the log', () => {
    const [one, two] = [1, 2].map((seed) => createGame(['Ann', 'Bob'], { seed, houseRules: ['dealtSpaces'] }))
    expect(one.owners).not.toEqual(two.owners)
    expect(one.events!.map(({ type, actorId }) => [type, actorId])).toEqual([['gameStarted', null], ['propertiesDealt', 0], ['propertiesDealt', 1]])
    expect(one.events![1]).toMatchObject({ propertyIndices: Object.keys(one.owners).map(Number).filter((index) => one.owners[index] === 0) })
    expect(one.worthHistory![0].every((worth) => worth > 1500)).toBe(true)
    expect(createGame(['Ann', 'Bob']).owners).toEqual({})
  })

  it('is kept in the saved game', () => {
    let stored: string | null = null
    const storage = { getItem: () => stored, setItem: (_: string, value: string) => { stored = value }, removeItem: () => { stored = null } }
    const dealt = createGame(['Ann', 'Bob'], { houseRules: ['dealtSpaces'] })
    saveGame(dealt, storage)
    const read = readGameSave(storage)
    expect(read).toMatchObject({ status: 'loaded', game: { owners: dealt.owners } })
    expect(read.status === 'loaded' && read.game.events).toEqual(dealt.events)
  })
})

describe('the first bankruptcy', () => {
  const broke = (houseRules: HouseRule[], owners: Record<number, number> = { 1: 0, 5: 0, 6: 1 }) => {
    const three = createGame(['Ann', 'Bob', 'Cid'], { houseRules })
    return rollAndMove({ ...three, players: three.players.map((player) => ({ ...player, cash: [10, 900, 700][player.id] })), owners }, [1, 3])
  }

  it('ends the game; whoever is worth the most wins', () => {
    const after = declareBankruptcy(broke(['firstBankruptcy']))
    expect(after).toMatchObject({ phase: 'gameOver', winnerId: 1, round: 1, debt: null, auction: null, bankAuctionQueue: null, owners: { 6: 1 } })
    expect(after.events!.slice(-2).map(({ type }) => type)).toEqual(['bankruptcy', 'gameWon'])
    expect(after.worthHistory!.length).toBeLessThanOrEqual(after.round!)
    let stored: string | null = null
    const storage = { getItem: () => stored, setItem: (_: string, value: string) => { stored = value }, removeItem: () => { stored = null } }
    saveGame(after, storage)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { phase: 'gameOver', winnerId: 1 } })
  })

  it('counts what the bankrupt player leaves to a creditor', () => {
    const start = broke(['firstBankruptcy'], { 5: 0, 6: 2 })
    const owing = { ...start, debt: { ...start.debt!, creditorId: 2 }, owners: { 5: 0, 39: 0, 6: 2 } }
    expect(declareBankruptcy(owing)).toMatchObject({ phase: 'gameOver', winnerId: 2, owners: { 5: 2, 39: 2, 6: 2 } })
  })

  it('lets the others pay their share of the same card first', () => {
    const four = createGame(['Ann', 'Bob', 'Cid', 'Dan'], { houseRules: ['firstBankruptcy'] })
    const owing: GameState = {
      ...four, phase: 'debt', debt: { debtorId: 1, creditorId: 0, amount: 5 }, debtResumePhase: 'endTurn',
      pendingPayments: [{ debtorId: 2, creditorId: 0, amount: 10 }, { debtorId: 3, creditorId: 0, amount: 10 }],
      players: four.players.map((player) => ({ ...player, cash: [1000, 0, 1010, 4][player.id] })),
    }
    const after = declareBankruptcy(owing)
    expect(after.players.map(({ cash }) => cash)).toEqual([1014, 0, 1000, 0])
    expect(after).toMatchObject({ phase: 'gameOver', winnerId: 0, debt: null, pendingPayments: [] })
  })

  it('does not end a game with the classic rules', () => {
    expect(declareBankruptcy(broke([])).phase).toBe('auction')
  })
})

describe('the first lap without buying', () => {
  const start = (changes: Partial<GameState['players'][number]> = {}) => {
    const game = createGame(['Ann', 'Bob'], { seed: 1, houseRules: ['firstLap'] })
    return { ...game, players: game.players.map((player) => player.id === 0 ? { ...player, ...changes } : player) }
  }

  it('lets nobody buy or auction a space before passing GO', () => {
    const landed = rollAndMove(start(), [1, 2])
    expect(landed).toMatchObject({ phase: 'endTurn', auction: null, owners: {} })
    expect(landed.events?.at(-1)).toMatchObject({ type: 'purchaseDeclined', propertyIndex: 3, firstLap: true })
    expect(validateGameState(landed)).toBe(true)
  })

  it('lets the player buy the space reached in the move that passes GO', () => {
    const landed = rollAndMove(start({ position: 38 }), [1, 4])
    expect(landed).toMatchObject({ phase: 'decision', players: [{ position: 3, lapped: true }, {}] })
    expect(validateGameState(landed)).toBe(true)
    // It counts for the rest of the game.
    expect(rollAndMove({ ...endTurn(pass({ ...landed, houseRules: ['firstLap', 'noAuctions'] })), current: 0, phase: 'roll' }, [1, 2]).phase).toBe('decision')
  })

  it('leaves other games alone', () => {
    const game = createGame(['Ann', 'Bob'], { seed: 1 })
    const landed = rollAndMove({ ...game, players: game.players.map((player) => ({ ...player, position: 38 })) }, [1, 4])
    expect('lapped' in landed.players[0]).toBe(false)
  })
})

describe('no rent for a player in Jail', () => {
  const visit = (inJail: boolean, houseRules: GameState['houseRules'] = ['noRentInJail'], extra: Partial<GameState> = {}) => {
    const game = createGame(['Ann', 'Bob'], { seed: 1, houseRules })
    return rollAndMove({ ...game, owners: { 3: 1 }, ...extra, players: game.players.map((player) => player.id === 1 ? { ...player, inJail, position: inJail ? 10 : 0 } : player) }, [1, 2])
  }

  it('is told in the log and moves no money', () => {
    const free = visit(true)
    expect(free).toMatchObject({ phase: 'endTurn', players: [{ cash: 1500 }, { cash: 1500 }] })
    expect(free.events?.at(-1)).toMatchObject({ type: 'rentWaived', propertyIndex: 3, ownerId: 1, actorId: 0 })
    expect(validateGameState(free)).toBe(true)
  })

  it('applies only with the rule, in Jail and to a space that earns something', () => {
    expect(visit(false).players[0].cash).toBe(1496)
    expect(visit(true, []).players[0].cash).toBe(1496)
    expect(visit(true, ['noRentInJail'], { mortgaged: [3] }).events?.at(-1)?.type).toBe('playerMoved')
  })

  it('makes a computer with the best streets leave Jail late in the game', () => {
    const game = createGame(['Ann', 'Bob'], { seed: 1, houseRules: ['noRentInJail'] })
    const jailed: GameState = { ...game, phase: 'jail', owners: { 1: 0, 3: 0, 5: 1 }, buildings: { 1: 3, 3: 3 }, players: game.players.map((player) => player.id === 0 ? { ...player, controller: 'computer', difficulty: 'hard', inJail: true, position: 10, cash: 3000 } : player) }
    expect(chooseComputerAction(jailed, 0, () => 0.5).type).toBe('payBail')
    expect(chooseComputerAction({ ...jailed, houseRules: undefined }, 0, () => 0.5).type).toBe('rollForDoubles')
    expect(chooseComputerAction({ ...jailed, buildings: {} }, 0, () => 0.5).type).toBe('rollForDoubles')
    expect(getAdvice({ ...jailed, players: jailed.players.map((player) => ({ ...player, controller: 'human', difficulty: null })) })).toEqual({ type: 'jail', action: 'payBail', reason: 'rents' })
    // Nobody moves after the last player of the last round.
    const last: GameState = { ...jailed, firstPlayer: 1, round: 20, roundLimit: 20 }
    expect(chooseComputerAction(last, 0, () => 0.5).type).toBe('rollForDoubles')
    expect(chooseComputerAction({ ...last, round: 15 }, 0, () => 0.5).type).toBe('payBail')
    // Everybody else moves once more: after the last player of the round before, and after the first of the last one.
    expect(chooseComputerAction({ ...last, round: 19 }, 0, () => 0.5).type).toBe('payBail')
    expect(chooseComputerAction({ ...last, firstPlayer: 0 }, 0, () => 0.5).type).toBe('payBail')
  })
})

it('games of computers with the new rules come to an end and can be saved', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { state } = simulateComputerGame(['Ann', 'Bob', 'Cid'], { seed, maxTurns: 1500, initialState: { ...createComputerGame(['Ann', 'Bob', 'Cid'], { seed }), houseRules: ['firstLap', 'noRentInJail'] } })
    expect(state.phase).toBe('gameOver')
    expect(validateGameState(state)).toBe(true)
    expect(state.events?.some(({ type }) => type === 'rentWaived')).toBe(true)
  }
}, 30_000)

it('says nothing about auctions in a game without them', () => {
  const text = (together: HouseRule[]) => describeHouseRule('firstLap', 'usa', 'pl', together).text
  expect(text(['firstLap'])).toContain('Licytować może każdy.')
  expect(text(['noAuctions', 'firstLap'])).not.toContain('Licytować')
})

it('tells a person in Jail before the first lap why to leave', () => {
  const base = createGame(['Ann', 'Bob'], { houseRules: ['firstLap'] })
  const jailed = (me: Partial<Player>): GameState => ({ ...base, phase: 'jail', players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true, position: 10, ...me } : player) })
  const three = (state: GameState): GameState => ({ ...state, players: [...state.players, { ...state.players[1], id: 2, name: 'Cid' }] })
  expect(getAdvice(three(jailed({})))).toEqual({ type: 'jail', action: 'payBail', reason: 'lap' })
  expect(getAdvice(three(jailed({ lapped: true })))).toEqual({ type: 'jail', action: 'payBail' })
})
