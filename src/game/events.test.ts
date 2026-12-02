import { describe, expect, it } from 'vitest'
import { SPACES } from '../board/spaces'
import { CARDS } from './cards'
import { acceptTrade, buy, chargePayment, createGame, declareBankruptcy, dropOutOfAuction, pass, placeAuctionBid, proposeTrade, rollAndMove, rejectTrade, rollForDoubles, useJailCard } from './rules'

describe('domain event history', () => {
  it('records a complete opening turn in deterministic chronological order', () => {
    const started = createGame(['Ann', 'Bob'])
    expect(started.events).toEqual([
      { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
    ])

    const landed = rollAndMove(started, [1, 2])
    expect(landed.phase).toBe('decision')
    expect(landed.events?.slice(1)).toMatchObject([
      { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [1, 2], total: 3, doubles: false, context: 'turn' },
      { id: 3, turn: 1, actorId: 0, type: 'playerMoved', from: 0, to: 3, steps: 3, viaCard: false, passedGo: false },
    ])

    const purchased = buy(landed)
    expect(purchased.owners[SPACES.findIndex((space) => space.name === 'Baltic Avenue')]).toBe(0)
    expect(purchased.events?.slice(1).map((event) => event.type)).toEqual([
      'diceRolled',
      'playerMoved',
      'propertyPurchased',
    ])
    expect(purchased.events?.map((event) => event.id)).toEqual([1, 2, 3, 4])
  })

  it('records a rent payment after the roll and movement that caused it', () => {
    const base = createGame(['Ann', 'Bob'])
    const property = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const state = {
      ...base,
      owners: { [property]: 1 },
    }
    const result = rollAndMove(state, [1, 2])
    expect(result.events?.map((event) => event.type)).toEqual([
      'gameStarted',
      'diceRolled',
      'playerMoved',
      'rentPaid',
    ])
    expect(result.events?.at(-1)).toMatchObject({
      id: 4,
      actorId: 0,
      type: 'rentPaid',
      propertyIndex: property,
      debtorId: 0,
      creditorId: 1,
    })
  })

  it('records card draws and their cash effects in chronological order', () => {
    const base = createGame(['Ann', 'Bob'])
    const dividendId = CARDS.chance.findIndex((card) => card.text.startsWith('Bank pays you a dividend'))
    const prepared = { ...base, decks: { ...base.decks, chance: { draw: [dividendId], discard: [] } } }
    const result = rollAndMove(prepared, [3, 4])
    expect(result.events?.slice(-4).map((event) => event.type)).toEqual([
      'diceRolled', 'playerMoved', 'cardDrawn', 'cashCollected',
    ])
    expect(result.events?.at(-2)).toMatchObject({ type: 'cardDrawn', deck: 'chance', cardId: dividendId })
    expect(result.events?.at(-2)).not.toHaveProperty('cardText')
    expect(result.events?.at(-2)).not.toHaveProperty('outcome')
    expect(result.events?.at(-1)).toMatchObject({ type: 'cashCollected', reason: 'card', amount: 50 })
  })

  it('records auction start, bids, drop-outs and the winner', () => {
    const landed = rollAndMove(createGame(['Ann', 'Bob']), [1, 2])
    const auction = pass(landed)
    expect(auction.events?.at(-1)).toMatchObject({ type: 'auction', action: 'started' })
    const bid = placeAuctionBid(auction, 0, 100)
    expect(bid.events?.at(-1)).toMatchObject({ type: 'auction', action: 'bid', bidderId: 0, amount: 100 })
    const finished = dropOutOfAuction(bid, 1)
    expect(finished.owners[3]).toBe(0)
    expect(finished.events?.slice(-2).map((event) => event.type === 'auction' ? event.action : event.type)).toEqual(['passed', 'won'])
  })

  it('records proposed and accepted player trades', () => {
    const base = createGame(['Ann', 'Bob'])
    const offer = { cash: 100, properties: [], jailFreeCards: [] }
    const request = { cash: 50, properties: [], jailFreeCards: [] }
    const proposed = proposeTrade(base, 0, 1, offer, request)
    expect(proposed.events?.at(-1)).toMatchObject({ type: 'trade', action: 'proposed', proposerId: 0, recipientId: 1 })
    const accepted = acceptTrade(proposed, 1)
    expect(accepted.players.map((player) => player.cash)).toEqual([1450, 1550])
    expect(accepted.events?.at(-1)).toMatchObject({ type: 'trade', action: 'accepted', proposerId: 0, recipientId: 1 })
    const rejected = rejectTrade(proposed, 1)
    expect(rejected.events?.at(-1)).toMatchObject({ type: 'trade', action: 'rejected', proposerId: 0, recipientId: 1 })
  })

  it('records Jail attempts and release by a Get Out of Jail Free card', () => {
    const base = createGame(['Ann', 'Bob'])
    const jailed = {
      ...base,
      phase: 'jail' as const,
      players: base.players.map((player) => player.id === 0
        ? { ...player, inJail: true, position: 10, jailAttempts: 0 }
        : player),
    }
    const failed = rollForDoubles(jailed, [1, 2])
    expect(failed.events?.slice(-2).map((event) => event.type)).toEqual(['diceRolled', 'jail'])
    expect(failed.events?.at(-1)).toMatchObject({ type: 'jail', action: 'attemptFailed', attempt: 1 })
    const holdingCard = {
      ...jailed,
      players: jailed.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance' as const] }
        : player),
    }
    const released = useJailCard(holdingCard)
    expect(released.events?.at(-1)).toMatchObject({ type: 'jail', action: 'releasedByCard', reason: 'card' })
  })

  it('records debt and bankruptcy when a player cannot pay a creditor', () => {
    const base = createGame(['Ann', 'Bob'])
    const indebted = chargePayment({
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }, 0, 1, 100, 'rent')
    expect(indebted.events?.slice(-2).map((event) => event.type)).toEqual(['rentPaid', 'debt'])
    const bankrupt = declareBankruptcy(indebted)
    expect(bankrupt.players[0].bankrupt).toBe(true)
    expect(bankrupt.events?.some((event) => event.type === 'bankruptcy' && event.debtorId === 0 && event.creditorId === 1)).toBe(true)
  })

  it('keeps a complete sample game history chronological across purchases, trades, auctions, rent, cards, Jail and bankruptcy', () => {
    const started = createGame(['Ann', 'Bob', 'Cy'])
    let game = rollAndMove(started, [1, 2])
    game = buy(game)

    const offer = { cash: 10, properties: [], jailFreeCards: [] }
    const request = { cash: 10, properties: [], jailFreeCards: [] }
    game = acceptTrade(proposeTrade(game, 0, 1, offer, request), 1)
    game = {
      ...game,
      phase: 'decision',
      players: game.players.map((player) => player.id === 0 ? { ...player, position: 6 } : player),
    }
    game = pass(game)
    game = placeAuctionBid(game, 0, 100)
    game = dropOutOfAuction(game, 1)
    game = dropOutOfAuction(game, 2)

    game = rollAndMove({
      ...game,
      current: 1,
      phase: 'roll',
      players: game.players.map((player) => player.id === 1 ? { ...player, position: 0 } : player),
    }, [1, 2])

    const dividendId = CARDS.chance.findIndex((card) => card.text.startsWith('Bank pays you a dividend'))
    game = rollAndMove({
      ...game,
      current: 2,
      phase: 'roll',
      players: game.players.map((player) => player.id === 2 ? { ...player, position: 4 } : player),
      decks: { ...game.decks, chance: { draw: [dividendId], discard: [] } },
    }, [1, 2])

    game = useJailCard({
      ...game,
      current: 2,
      phase: 'jail',
      players: game.players.map((player) => player.id === 2
        ? { ...player, inJail: true, position: 10, jailAttempts: 0, jailFreeCards: ['chance' as const] }
        : player),
    })

    game = chargePayment({
      ...game,
      players: game.players.map((player) => player.id === 2 ? { ...player, cash: 0 } : player),
    }, 2, 0, 100, 'rent')
    game = declareBankruptcy(game)
    game = chargePayment({
      ...game,
      current: 1,
      phase: 'endTurn',
      players: game.players.map((player) => player.id === 1 ? { ...player, cash: 0 } : player),
    }, 1, 0, 100, 'rent')
    game = declareBankruptcy(game)

    const types = game.events?.map((event) => event.type) ?? []
    expect(types).toEqual([
      'gameStarted',
      'diceRolled', 'playerMoved', 'propertyPurchased',
      'trade', 'trade',
      'purchaseDeclined', 'auction', 'auction', 'auction', 'auction', 'auction',
      'diceRolled', 'playerMoved', 'rentPaid',
      'diceRolled', 'playerMoved', 'cardDrawn', 'cashCollected',
      'jail',
      'rentPaid', 'debt', 'bankruptcy',
      'rentPaid', 'debt', 'bankruptcy', 'gameWon',
    ])
    expect(game.events?.map((event) => event.id)).toEqual(
      Array.from({ length: game.events?.length ?? 0 }, (_, index) => index + 1),
    )
    expect(game.events?.every((event, index, events) =>
      index === 0 || event.turn >= events[index - 1].turn,
    )).toBe(true)
  })


})