import { describe, expect, it, vi } from 'vitest'
import { createGame, canBuy, pass } from '../rules'
import { getEdition } from '../../editions'
import type { GameState } from '../state'
import { chooseComputerAction } from './index'
import { advanceComputerState, getComputerActorId } from './driver'
import { skipComputerActionsUntilHuman } from './skip-to-human'

const asComputer = (state: GameState, playerId = state.players[state.current].id): GameState => ({
  ...state,
  players: state.players.map((player) => player.id === playerId
    ? { ...player, controller: 'computer' as const }
    : player),
})

const decisionState = (cash = 1500): GameState => {
  const game = asComputer(createGame(['CPU', 'Human']))
  const position = getEdition(game.editionId).spaces.findIndex(({ space }) =>
    space.type === 'property' && space.name === 'Mediterranean Avenue')
  return {
    ...game,
    phase: 'decision',
    players: game.players.map((player) => player.id === 0
      ? { ...player, position, cash }
      : player),
  }
}

describe('computer action strategy', () => {
  it('rolls two legal dice using the injected random source', () => {
    const state = asComputer(createGame(['CPU', 'Human']))
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'roll', dice: [1, 1] })
    expect(chooseComputerAction(state, 0, () => 0.999999)).toEqual({ type: 'roll', dice: [6, 6] })
  })

  it('is deterministic for the same injected random sequence', () => {
    const state = asComputer(createGame(['CPU', 'Human']))
    const choose = () => {
      const values = [0.2, 0.8]
      return chooseComputerAction(state, 0, () => values.shift() ?? 0)
    }
    expect(choose()).toEqual(choose())
  })

  it('rejects invalid random values and non-acting or human players', () => {
    const state = asComputer(createGame(['CPU', 'Human']))
    expect(() => chooseComputerAction(state, 0, () => 1)).toThrow(RangeError)
    expect(() => chooseComputerAction(state, 1, () => 0)).toThrow()
    expect(() => chooseComputerAction(createGame(['Human', 'Other']), 0, () => 0)).toThrow()
  })

  it('buys a property while preserving the configured cash reserve', () => {
    const state = decisionState(1500)
    expect(canBuy(state)).toBe(true)
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'buy' })
  })

  it('passes when the purchase would breach the cash reserve', () => {
    const state = decisionState(200)
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'pass' })
  })

  it('applies the selected purchase through the domain transition', () => {
    const state = decisionState()
    const position = state.players[0].position
    const next = advanceComputerState(state, () => 0)
    expect(next.owners[position]).toBe(0)
    expect(next.players[0].cash).toBeLessThan(state.players[0].cash)
  })

  it('ends the turn in the endTurn phase', () => {
    const state = { ...asComputer(createGame(['CPU', 'Human'])), phase: 'endTurn' as const }
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'endTurn' })
  })

  it('uses a jail card when bail would consume the reserve', () => {
    const game = asComputer(createGame(['CPU', 'Human', 'Third']))
    const state: GameState = {
      ...game,
      phase: 'jail',
      players: game.players.map((player) => player.id === 0
        ? { ...player, inJail: true, jailFreeCards: ['chance'], cash: 50 }
        : player),
    }
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'useJailCard' })
  })

  it('pays bail early when affordable without breaching the reserve', () => {
    const game = asComputer(createGame(['CPU', 'Human', 'Third']))
    const state: GameState = {
      ...game,
      phase: 'jail',
      players: game.players.map((player) => player.id === 0
        ? { ...player, inJail: true, jailFreeCards: ['chance'], cash: 1500 }
        : player),
    }
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'payBail' })
  })

  it('uses doubles attempts in late game even when a release card is held', () => {
    const game = asComputer(createGame(['CPU', 'Human', 'Third']))
    const state: GameState = {
      ...game,
      phase: 'jail',
      players: game.players.map((player) => player.id === 0
        ? { ...player, inJail: true, jailFreeCards: ['chance'] }
        : { ...player, bankrupt: true }),
    }
    expect(chooseComputerAction(state, 0, () => 0)).toEqual({ type: 'rollForDoubles', dice: [1, 1] })
  })
})

describe('skip computer actions until human turn', () => {
  it('resolves a computer turn synchronously and stops when the human becomes the actor', () => {
    const base = createGame(['CPU', 'Human'])
    const mixed = { ...base, players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer' as const } : player) }
    const next = skipComputerActionsUntilHuman(mixed, () => 0.3)
    expect(next).not.toBe(mixed)
    expect(next.phase).not.toBe('gameOver')
    const actorId = getComputerActorId(next)
    const actor = next.players.find((player) => player.id === actorId)
    expect(actor?.controller).toBe('human')
  })

  it('leaves a human-controlled decision and a finished game unchanged', () => {
    const human = createGame(['Human', 'Other'])
    expect(skipComputerActionsUntilHuman(human)).toBe(human)
    const finished = { ...human, phase: 'gameOver' as const }
    expect(skipComputerActionsUntilHuman(finished)).toBe(finished)
  })

  it('stops at a human-controlled blocking decision even when another computer is current', () => {
    const base = createGame(['Human', 'CPU'])
    const debtState: GameState = { ...base, current: 1, phase: 'debt', debt: { debtorId: 0, creditorId: null, amount: 10 } }
    expect(skipComputerActionsUntilHuman(debtState)).toBe(debtState)
  })
})

describe('computer turn driver', () => {
  it('resolves the actor from the debt queue rather than the current turn pointer', () => {
    const base = asComputer(createGame(['Human', 'CPU']), 1)
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 25 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 100 } : player),
    }
    expect(getComputerActorId(state)).toBe(1)
    expect(advanceComputerState(state)).not.toBe(state)
    expect(advanceComputerState(state).debt).toBeNull()
  })

  it('declares bankruptcy when the computer cannot pay the queued debt', () => {
    const base = asComputer(createGame(['Human', 'CPU']), 1)
    const state: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: null, amount: 25 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }
    const next = advanceComputerState(state)
    expect(next.players.find((player) => player.id === 1)?.bankrupt).toBe(true)
  })

  it('automatically bids for a computer bidder in an auction', () => {
    const base = decisionState()
    const auctionState = pass(base)
    expect(auctionState.phase).toBe('auction')
    expect(auctionState.auction?.currentBidderId).not.toBeNull()
    if (auctionState.phase !== 'auction' || auctionState.auction?.currentBidderId == null) {
      throw new Error('Expected pass() to start an auction with an active bidder.')
    }
    const bidderId = auctionState.auction.currentBidderId
    const computerAuction = {
      ...auctionState,
      current: (auctionState.current + 1) % auctionState.players.length,
      players: auctionState.players.map((player) => player.id === bidderId
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    expect(getComputerActorId(computerAuction)).toBe(bidderId)
    const next = advanceComputerState(computerAuction)
    expect(next.auction?.highestBidderId).toBe(bidderId)
    expect(next.auction?.currentBid).toBe(20)
  })

  it('does not advance a human actor or a finished game', () => {
    const human = createGame(['Human', 'Other'])
    expect(advanceComputerState(human)).toBe(human)
    const finished = { ...asComputer(human), phase: 'gameOver' as const }
    expect(getComputerActorId(finished)).toBeUndefined()
    expect(advanceComputerState(finished)).toBe(finished)
  })

  it('leaves debt and auction decisions to human-controlled actors', () => {
    const base = createGame(['Human', 'Computer'])
    const debtState: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 10 },
    }
    expect(getComputerActorId(debtState)).toBe(0)
    expect(advanceComputerState(debtState)).toBe(debtState)

    const auctionState: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(advanceComputerState(auctionState)).toBe(auctionState)
  })

  it('switches cleanly between computer and human turns', () => {
    const base = createGame(['Human', 'CPU'])
    const mixed = {
      ...base,
      players: base.players.map((player) => player.id === 1
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    expect(getComputerActorId(mixed)).toBe(0)
    expect(advanceComputerState(mixed)).toBe(mixed)
    const computerTurn = { ...mixed, current: 1 }
    expect(getComputerActorId(computerTurn)).toBe(1)
    expect(advanceComputerState(computerTurn)).not.toBe(computerTurn)
  })
})

describe('difficulty-specific purchase decisions', () => {
  function purchaseState(difficulty: 'easy' | 'normal' | 'hard'): GameState {
    const base = createGame(['CPU', 'Human'])
    const target = getEdition(base.editionId).spaces.findIndex(({ space }) =>
      space.type === 'property' && space.price <= 200,
    )
    return {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const, difficulty, position: target }
        : player),
    }
  }

  it('allows Easy to pass on a clearly affordable purchase when its mistake roll succeeds', () => {
    expect(chooseComputerAction(purchaseState('easy'), 0, () => 0.649)).toEqual({ type: 'pass' })
  })

  it('allows Easy to buy when its mistake roll is outside the 65 percent range', () => {
    expect(chooseComputerAction(purchaseState('easy'), 0, () => 0.65)).toEqual({ type: 'buy' })
  })

  it('lets Hard buy a property while preserving its reduced purchase reserve', () => {
    const base = purchaseState('normal')
    const property = getEdition(base.editionId).spaces[base.players[0].position]
    if (!property || !('price' in property.space)) throw new Error('Expected a purchasable space.')
    const cash = property.space.price + 450
    const normal = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash } : player),
    }
    const hard = {
      ...normal,
      players: normal.players.map((player) => player.id === 0
        ? { ...player, difficulty: 'hard' as const }
        : player),
    }
    expect(chooseComputerAction(normal, 0, () => 0)).toEqual({ type: 'pass' })
    expect(chooseComputerAction(hard, 0, () => 0)).toEqual({ type: 'buy' })
  })

  it.each(['normal', 'hard'] as const)('always follows the baseline purchase decision for %s without a mistake roll', (difficulty) => {
    expect(chooseComputerAction(purchaseState(difficulty), 0, () => {
      throw new Error(`${difficulty} must not consume a suboptimal-move roll.`)
    })).toEqual({ type: 'buy' })
  })
})

describe('difficulty integration through the computer driver', () => {
  it('prioritizes an affordable Hard property purchase before optional building', () => {
    const base = createGame(['CPU', 'Opponent'])
    const edition = getEdition(base.editionId)
    const groupIndexes = edition.colourGroups.brown.map((id) =>
      edition.spaces.findIndex((entry) => entry.id === id),
    )
    const target = edition.spaces.findIndex((entry, index) =>
      entry.space.type === 'property' && !groupIndexes.includes(index),
    )
    const state: GameState = {
      ...base,
      phase: 'decision',
      owners: Object.fromEntries(groupIndexes.map((index) => [index, 0])),
      players: base.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const, difficulty: 'hard' as const, cash: 800, position: target }
        : { ...player, position: (groupIndexes[0] - 7 + edition.spaces.length) % edition.spaces.length }),
    }

    const next = advanceComputerState(state, () => 0)
    expect(next.owners[target]).toBe(0)
    expect(next.buildings).toEqual({})
  })

  function affordableDecision(difficulty: 'easy' | 'normal' | 'hard'): GameState {
    const base = createGame(['CPU', 'Human'])
    const target = getEdition(base.editionId).spaces.findIndex(({ space }) =>
      space.type === 'property' && space.price <= 200,
    )
    return {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const, difficulty, position: target }
        : player),
    }
  }

  it('applies exactly one Easy mistake roll to the complete decision step', () => {
    const belowThreshold = vi.fn(() => 0.149)
    const aboveThreshold = vi.fn(() => 0.9)
    const declined = advanceComputerState(affordableDecision('easy'), belowThreshold)
    const purchased = advanceComputerState(affordableDecision('easy'), aboveThreshold)
    expect(declined.phase).toBe('auction')
    expect(Object.values(purchased.owners)).toContain(0)
    expect(belowThreshold).toHaveBeenCalledTimes(1)
    expect(aboveThreshold).toHaveBeenCalledTimes(1)
  })

  it.each(['normal', 'hard'] as const)('does not request suboptimal randomness from %s during a decision', (difficulty) => {
    expect(() => advanceComputerState(affordableDecision(difficulty), () => {
      throw new Error(`${difficulty} must not roll for a suboptimal decision.`)
    })).not.toThrow()
  })
})

describe('difficulty-specific trade acceptance', () => {
  function pendingOffer(difficulty: 'easy' | 'normal' | 'hard'): GameState {
    const base = createGame(['Human', 'CPU'])
    return {
      ...base,
      phase: 'trade',
      current: 0,
      players: base.players.map((player) => player.id === 1
        ? { ...player, controller: 'computer' as const, difficulty }
        : player),
      trade: {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 1100, properties: [], jailFreeCards: [] },
        request: { cash: 1000, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
  }

  it('applies each seat threshold to the same marginally favourable offer', () => {
    const easy = advanceComputerState(pendingOffer('easy'), () => 0.9)
    const normal = advanceComputerState(pendingOffer('normal'))
    const hard = advanceComputerState(pendingOffer('hard'))
    expect(easy.events?.at(-1)).toMatchObject({ type: 'trade', action: 'accepted' })
    expect(normal.events?.at(-1)).toMatchObject({ type: 'trade', action: 'accepted' })
    expect(hard.events?.at(-1)).toMatchObject({ type: 'trade', action: 'rejected' })
  })
})
