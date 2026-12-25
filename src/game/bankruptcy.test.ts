import { describe, expect, it } from 'vitest'
import { INCOME_TAX_AMOUNT, SPACES, mortgageInterest, unmortgageCost } from '../board/spaces'
import { CARDS } from './cards'
import { validateGameState } from './persistence'
import {
  JAIL_BAIL,
  JAIL_POSITION,
  createGame,
  declareBankruptcy,
  dropOutOfAuction,
  endTurn,
  payDebt,
  unmortgageProperty,
  rollAndMove,
  rollForDoubles,
} from './rules'
import type { GameState } from './state'

const index = (name: string) => SPACES.findIndex((space) => space.name === name)

describe('unaffordable mandatory payments', () => {
  it('pauses on unaffordable rent without a negative balance', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 0, cash: 1 } : player),
      owners: { [index('Baltic Avenue')]: 1 },
    }

    const result = rollAndMove(state, [1, 2])

    expect(result.players[0].cash).toBe(0)
    expect(result.players[1].cash).toBe(1501)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 3 })
    expect(result.phase).toBe('debt')
  })

  it('pauses on unaffordable tax without a negative balance', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 1, cash: 50 } : player),
    }

    const result = rollAndMove(state, [1, 2])

    expect(result.players[0].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: INCOME_TAX_AMOUNT - 50 })
    expect(result.phase).toBe('debt')
  })

  it('pauses on an unaffordable Chance card payment and blocks further play', () => {
    const game = createGame(['Ann', 'Bob'])
    const cardId = CARDS.chance.findIndex((card) => card.text.startsWith('Speeding fine'))
    const state: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 0 ? { ...player, cash: 5 } : player),
      decks: { ...game.decks, chance: { draw: [cardId], discard: [] } },
    }

    const result = rollAndMove(state, [3, 4])

    expect(result.players[0].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: 10 })
    expect(result.phase).toBe('debt')
    expect(rollAndMove(result, [1, 1])).toBe(result)
    expect(endTurn(result)).toBe(result)
  })

  it('pauses on unaffordable mandatory bail after the third failed Jail roll', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      current: 1,
      phase: 'jail',
      players: game.players.map((player) => player.id === 1
        ? { ...player, position: JAIL_POSITION, inJail: true, jailAttempts: 2, cash: 20 }
        : player),
    }

    const result = rollForDoubles(state, [1, 2])

    expect(result.players[1].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 1, creditorId: null, amount: JAIL_BAIL - 20 })
    expect(result.players[1]).toMatchObject({ position: JAIL_POSITION, inJail: true, jailAttempts: 3 })
    expect(result.phase).toBe('debt')
  })

  it('resumes the forced-bail sequence only after the full debt is paid', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      current: 1,
      phase: 'jail',
      players: game.players.map((player) => player.id === 1
        ? { ...player, position: JAIL_POSITION, inJail: true, jailAttempts: 2, cash: 20 }
        : player),
    }
    const indebted = rollForDoubles(state, [1, 2])
    const funded = {
      ...indebted,
      players: indebted.players.map((player) => player.id === 1
        ? { ...player, cash: JAIL_BAIL - 20 }
        : player),
    }

    const paid = payDebt(funded)

    expect(paid.debt).toBeNull()
    expect(paid.players[1]).toMatchObject({
      cash: 0,
      position: JAIL_POSITION + 3,
      inJail: false,
      jailAttempts: 0,
    })
    expect(paid.phase).toBe('auction')
    expect(paid.auction?.propertyIndex).toBe(JAIL_POSITION + 3)
  })
})


describe('winner resolution after bankruptcy', () => {
  it.each([
    ['bankruptcy to the bank', null],
    ['bankruptcy to another player', 0],
  ] as const)('sets the sole survivor as winner after %s', (_label, creditorId) => {
    const base = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 1, creditorId, amount: 100 },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 25 }
        : player),
      owners: { 1: 1 },
    }

    const finished = declareBankruptcy(state)

    expect(finished.players.filter((player) => !player.bankrupt).map((player) => player.id)).toEqual([0])
    expect(finished.phase).toBe('gameOver')
    expect(finished.winnerId).toBe(0)
    expect(finished.current).toBe(0)
    expect(finished.debt).toBeNull()
    expect(finished.pendingPayments).toEqual([])
    expect(finished.debtResumePhase).toBeNull()
    expect(finished.debtContinuation).toBeNull()
    expect(finished.dice).toBeNull()
    expect(finished.doublesCount).toBe(0)
    expect(finished.owners[1]).toBe(creditorId === null ? undefined : 0)
  })

  it('does not finish while multiple non-bankrupt players remain', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }

    const afterFirstElimination = declareBankruptcy(state)

    expect(afterFirstElimination.players.filter((player) => !player.bankrupt)).toHaveLength(2)
    expect(afterFirstElimination.phase).not.toBe('gameOver')
    expect(afterFirstElimination.winnerId).toBeNull()
  })
})

describe('mortgaged properties transferred through bankruptcy', () => {
  it('transfers mortgaged property and immediately charges the new owner 10% interest', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 1 },
      mortgaged: [baltic],
    }
    const result = declareBankruptcy(state)
    expect(result.owners[baltic]).toBe(0)
    expect(result.mortgaged).toEqual([baltic])
    expect(result.players[0].cash).toBe(1497)
    expect(result.debt).toBeNull()
    expect(result.phase).toBe('endTurn')
    expect(result.message).toContain('mortgage transfer interest')
  })

  it('charges rounded-up interest separately for each transferred mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const park = index('Park Place')
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [park]: 1, [baltic]: 1 },
      mortgaged: [park, baltic],
    }
    const result = declareBankruptcy(state)
    expect(result.players[0].cash).toBe(1479)
    expect(result.owners).toMatchObject({ [park]: 0, [baltic]: 0 })
    expect(result.mortgaged).toEqual([park, baltic])
  })

  it('charges rounded-up transfer interest for properties, railroads and utilities while retaining every mortgage', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const transferred = ['Baltic Avenue', 'Park Place', 'Reading Railroad', 'Electric Company'].map(index)
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: Object.fromEntries(transferred.map((spaceIndex) => [spaceIndex, 1])),
      mortgaged: transferred,
    }
    const expectedInterest = transferred.reduce((total, spaceIndex) => {
      const space = SPACES[spaceIndex]
      return total + ('price' in space ? mortgageInterest(space) : 0)
    }, 0)

    const result = declareBankruptcy(state)

    expect(expectedInterest).toBe(39)
    expect(result.players[0].cash).toBe(1500 - expectedInterest)
    expect(result.owners).toMatchObject(Object.fromEntries(transferred.map((spaceIndex) => [spaceIndex, 0])))
    expect(result.mortgaged).toEqual(transferred)
    expect(result.debt).toBeNull()
    expect(result.message).toContain('$39')
  })

  it('does not charge mortgage interest when the debtor goes bankrupt to the bank', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 100 },
      owners: { [baltic]: 1 },
      mortgaged: [baltic],
    }
    const result = declareBankruptcy(state)
    expect(result.owners[baltic]).toBeUndefined()
    expect(result.mortgaged).toEqual([baltic])
    expect(result.players[0].cash).toBe(1500)
    expect(result.debt).toBeNull()
  })

  it('creates a bank debt for unpaid transfer interest without removing the mortgage', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1 } : { ...player, cash: 0 }),
      owners: { [baltic]: 1 },
      mortgaged: [baltic],
    }
    const result = declareBankruptcy(state)
    expect(result.players[0].cash).toBe(0)
    expect(result.debt).toEqual({ debtorId: 0, creditorId: null, amount: 2 })
    expect(result.phase).toBe('debt')
    expect(result.owners[baltic]).toBe(0)
    expect(result.mortgaged).toEqual([baltic])
    expect(result.pendingPayments).toEqual([])
  })
})

describe('mortgage transfer debt recovery', () => {
  it('lets the recipient settle transfer-interest debt and later unmortgage for the full cost', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 1 }
        : player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 1 },
      mortgaged: [baltic],
    }

    const transferred = declareBankruptcy(state)
    expect(transferred.debt).toEqual({ debtorId: 0, creditorId: null, amount: 2 })
    expect(transferred.mortgaged).toEqual([baltic])
    expect(transferred.owners[baltic]).toBe(0)

    const funded: GameState = {
      ...transferred,
      players: transferred.players.map((player) => player.id === 0
        ? { ...player, cash: unmortgageCost(SPACES[baltic] as Extract<typeof SPACES[number], { price: number }>) + 2 }
        : player),
    }
    const settled = payDebt(funded)
    expect(settled.debt).toBeNull()
    expect(settled.players[0].cash).toBe(unmortgageCost(SPACES[baltic] as Extract<typeof SPACES[number], { price: number }>))
    expect(settled.owners[baltic]).toBe(0)
    expect(settled.mortgaged).toEqual([baltic])

    const released = unmortgageProperty(settled, baltic)
    expect(released.debt).toBeNull()
    expect(released.players[0].cash).toBe(0)
    expect(released.mortgaged).toEqual([])
    expect(released.owners[baltic]).toBe(0)
  })

  it('allows the recipient to go bankrupt to the bank if transfer interest remains unaffordable', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 1 }
        : player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 1 },
      mortgaged: [baltic],
    }

    const transferred = declareBankruptcy(state)
    const eliminated = declareBankruptcy(transferred)
    expect(eliminated.players[0].bankrupt).toBe(true)
    expect(eliminated.owners[baltic]).toBeUndefined()
    // The game is over, so the street is not auctioned with its mortgage any more.
    expect(eliminated.phase).toBe('gameOver')
    expect(eliminated.mortgaged).toEqual([])
    expect(eliminated.debt).toBeNull()
  })

})


describe('bankruptcy auction queue state', () => {
  it('initializes an empty serializable bank-auction continuation', () => {
    const game = createGame(['Ann', 'Bob'])

    expect(game.bankAuctionQueue).toBeNull()
    expect(JSON.parse(JSON.stringify(game))).toMatchObject({
      bankAuctionQueue: null,
      auction: null,
      phase: 'roll',
    })
  })

  it('preserves deterministic property order and the resume phase when serialized', () => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      bankAuctionQueue: {
        propertyIndices: [1, 5, 12, 28],
        resumePhase: 'endTurn',
      },
    }

    expect(JSON.parse(JSON.stringify(state)).bankAuctionQueue).toEqual({
      propertyIndices: [1, 5, 12, 28],
      resumePhase: 'endTurn',
    })
  })
})


describe('bankruptcy to bank auction queue', () => {
  it('starts the first bank auction after bankruptcy and queues remaining properties in board order', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const park = index('Park Place')
    const reading = index('Reading Railroad')
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [park]: 1, [baltic]: 1, [reading]: 1 },
      mortgaged: [park, baltic],
    }

    const result = declareBankruptcy(state)

    expect(result.phase).toBe('auction')
    expect(result.auction?.propertyIndex).toBe(baltic)
    expect(result.auction?.participants.map(({ playerId }) => playerId)).toEqual([0, 2])
    expect(result.auction?.participants.some(({ playerId }) => playerId === 1)).toBe(false)
    expect(result.bankAuctionQueue).toEqual({
      propertyIndices: [reading, park],
      resumePhase: 'endTurn',
    })
    expect(result.owners).toEqual({})
    expect(result.mortgaged).toEqual([park, baltic])
    expect(result.players[0].cash).toBe(1500)
    expect(result.players[2].cash).toBe(1500)
  })

  it('does not start bank auctions until queued payments have been processed', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 1 },
      pendingPayments: [{ debtorId: 2, creditorId: 0, amount: 25 }],
    }

    const result = declareBankruptcy(state)

    expect(result.players[0].cash).toBe(1525)
    expect(result.debt).toBeNull()
    expect(result.pendingPayments).toEqual([])
    expect(result.phase).toBe('auction')
    expect(result.auction?.propertyIndex).toBe(baltic)
  })

  it('does not auction properties transferred to a player creditor', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 100 },
      owners: { [baltic]: 1 },
    }

    const result = declareBankruptcy(state)

    expect(result.owners[baltic]).toBe(0)
    expect(result.bankAuctionQueue).toBeNull()
    expect(result.auction).toBeNull()
    expect(result.phase).toBe('endTurn')
  })
})


describe('bank auction continuation after bankruptcy', () => {
  it('preserves the active player turn when another player is bankrupted off-turn', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      dice: [4, 4],
      doublesCount: 1,
      debtResumePhase: 'roll',
      debt: { debtorId: 1, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 1 },
    }

    const result = declareBankruptcy(state)

    expect(result.phase).toBe('auction')
    expect(result.current).toBe(0)
    expect(result.dice).toEqual([4, 4])
    expect(result.doublesCount).toBe(1)
    expect(result.bankAuctionQueue?.resumePhase).toBe('roll')
  })

  it('appends properties from successive bank bankruptcies without losing the interrupted turn', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const park = index('Park Place')
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      dice: [3, 3],
      doublesCount: 1,
      debtResumePhase: 'roll',
      debt: { debtorId: 2, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 2 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 2 },
      bankAuctionQueue: { propertyIndices: [park], resumePhase: 'roll' },
    }

    const result = declareBankruptcy(state)

    expect(result.phase).toBe('auction')
    // The existing queued property and newly returned property are merged
    // into board order, so Baltic Avenue is auctioned before Park Place.
    expect(result.auction?.propertyIndex).toBe(baltic)
    expect(result.bankAuctionQueue).toEqual({
      propertyIndices: [park],
      resumePhase: 'roll',
    })
    expect(result.current).toBe(0)
    expect(result.doublesCount).toBe(1)
  })

  it('finishes the game instead of starting auctions when only one player survives', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 1 },
    }

    const result = declareBankruptcy(state)

    expect(result.phase).toBe('gameOver')
    expect(result.winnerId).toBe(0)
    expect(result.bankAuctionQueue).toBeNull()
    expect(result.auction).toBeNull()
  })
})


describe('active-player bankruptcy turn transition', () => {
  it('moves to the next surviving player and resumes their turn after the bank auction', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const baltic = index('Baltic Avenue')
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      dice: [4, 4],
      doublesCount: 1,
      debtResumePhase: 'roll',
      debt: { debtorId: 0, creditorId: null, amount: 100 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
      owners: { [baltic]: 0 },
    }

    const bankrupt = declareBankruptcy(state)

    expect(bankrupt.current).toBe(1)
    expect(bankrupt.phase).toBe('auction')
    expect(bankrupt.dice).toBeNull()
    expect(bankrupt.doublesCount).toBe(0)
    expect(bankrupt.bankAuctionQueue?.resumePhase).toBe('roll')

    const firstDrop = dropOutOfAuction(bankrupt, 1)
    const completed = dropOutOfAuction(firstDrop, 2)

    expect(completed.phase).toBe('roll')
    expect(completed.current).toBe(1)
    expect(completed.players[0].bankrupt).toBe(true)
    expect(completed.bankAuctionQueue).toBeNull()
  })
})

describe('next player after the active player goes bankrupt', () => {
  const bankruptAnn = (owners: GameState['owners'], inJail: boolean) => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return declareBankruptcy({
      ...base,
      owners,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 10 },
      debtResumePhase: 'endTurn',
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 0 }
        : player.id === 1 ? { ...player, inJail, position: inJail ? 10 : 0 } : player),
    })
  }

  it('starts in the Jail phase when they are in Jail, and in the roll phase otherwise', () => {
    expect(bankruptAnn({}, true)).toMatchObject({ current: 1, phase: 'jail' })
    expect(bankruptAnn({}, false)).toMatchObject({ current: 1, phase: 'roll' })
  })

  it('resumes in the Jail phase after the bankrupt player’s properties were auctioned', () => {
    let state = bankruptAnn({ 1: 0 }, true)
    expect(state.phase).toBe('auction')
    while (state.phase === 'auction') state = dropOutOfAuction(state, state.auction!.currentBidderId!)
    expect(state).toMatchObject({ current: 1, phase: 'jail', bankAuctionQueue: null })
    expect(validateGameState(state)).toBe(true)
  })

  it.each([['roll', true, 'jail'], ['endTurn', false, 'roll']] as const)(
    'does not take over what the auctions of an earlier bankruptcy returned to (%s)', (resumePhase, inJail, expected) => {
      // The active player cannot pay the interest on what they won in the auction.
      const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
      let state = declareBankruptcy({
        ...base,
        phase: 'debt',
        debt: { debtorId: 0, creditorId: null, amount: 10 },
        debtResumePhase: 'endTurn',
        bankAuctionQueue: { propertyIndices: [3], resumePhase },
        players: base.players.map((player) => player.id === 0
          ? { ...player, cash: 0 }
          : player.id === 3 ? { ...player, bankrupt: true, cash: 0, position: -1 }
          : player.id === 1 ? { ...player, inJail, position: inJail ? 10 : 0 } : player),
        bankruptcyOrder: [3],
      })
      while (state.phase === 'auction') state = dropOutOfAuction(state, state.auction!.currentBidderId!)
      expect(state).toMatchObject({ current: 1, phase: expected, bankAuctionQueue: null })
    })
})

describe('the bankruptcy that ends the game', () => {
  /** Bob, the last seat, lands on Income Tax with nothing but a mortgaged street. */
  const broke = (): GameState => {
    const game = createGame(['Ann', 'Bob'])
    const state: GameState = {
      ...game,
      current: 1,
      round: 7,
      worthHistory: Array.from({ length: 7 }, () => [1500, 1500]),
      players: game.players.map((player) => player.id === 1 ? { ...player, position: 0, cash: 5 } : player),
      owners: { [index('Baltic Avenue')]: 1 },
      mortgaged: [index('Baltic Avenue')],
    }
    return declareBankruptcy(rollAndMove(state, [1, 3]))
  }

  it('leaves a state that can be saved, without mortgages nobody owns', () => {
    const over = broke()
    expect(over.phase).toBe('gameOver')
    expect(over.mortgaged).toEqual([])
    expect(validateGameState(over)).toBe(true)
  })

  it('does not start a round that nobody plays', () => {
    const over = broke()
    expect(over.round).toBe(7)
    expect(over.worthHistory).toHaveLength(7)
  })
})
