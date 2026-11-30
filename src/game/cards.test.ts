import { describe, expect, it } from 'vitest'
import { SPACES } from '../board/spaces'
import { CARDS, shuffled, shuffledWithSeed } from './cards'
import { JAIL_POSITION, buy, canUseJailCard, createGame, endTurn, rollAndMove, useJailCard } from './rules'
import type { DeckName, GameState } from './state'

const idx = (name: string) => SPACES.findIndex((s) => s.name === name)
const cardId = (deck: DeckName, text: string) => {
  const id = CARDS[deck].findIndex((c) => c.text.startsWith(text))
  if (id < 0) throw new Error(`No card "${text}"`)
  return id
}

/** Player 0 stands on `position`; the given deck's draw pile starts with `top`. */
function setup(deck: DeckName, top: string[], position: number, extra: Partial<GameState> = {}, players = 2): GameState {
  const game = createGame(['Ann', 'Bob', 'Cat', 'Dan'].slice(0, players))
  return {
    ...game,
    players: game.players.map((p) => (p.id === 0 ? { ...p, position } : p)),
    decks: { ...game.decks, [deck]: { draw: top.map((t) => cardId(deck, t)), discard: [] } },
    ...extra,
  }
}

/** Ann at Chance (7) rolls onto it; at Community Chest (17 from 10 or 33 from 30) likewise. */
const chanceFrom = (top: string, from: number, roll: [number, number], extra: Partial<GameState> = {}, players = 2) =>
  rollAndMove(setup('chance', [top], from, extra, players), roll)
const chest = (top: string, extra: Partial<GameState> = {}, players = 2) =>
  rollAndMove(setup('communityChest', [top], 30, extra, players), [1, 2]) // 33 = Community Chest

describe('deck setup', () => {
  it('shuffles both decks deterministically from a seed and accepts an injected shuffle', () => {
    const game = createGame(['A', 'B'], { seed: 12345 })
    const again = createGame(['A', 'B'], { seed: 12345 })
    expect(game.decks).toEqual(again.decks)
    expect(game.randomState).toBe(again.randomState)

    const reversed = createGame(['A', 'B'], { shuffle: (items) => [...items].reverse() })
    expect(reversed.decks.communityChest.draw[0]).toBe(CARDS.communityChest.length - 1)
  })
  it('shuffled is deterministic for a fixed random source and keeps every card', () => {
    const a = shuffled([1, 2, 3, 4, 5], () => 0)
    expect(a).toEqual(shuffled([1, 2, 3, 4, 5], () => 0))
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5])
  })
})

describe('drawing from card spaces', () => {
  it('draws from the Chance deck and discards the card', () => {
    const s = chanceFrom('Bank pays you a dividend', 0, [3, 4])
    expect(s.players[0].cash).toBe(1550)
    expect(s.decks.chance.draw).toEqual([])
    expect(s.decks.chance.discard).toEqual([cardId('chance', 'Bank pays you a dividend')])
    expect(s.lastCard).toMatchObject({ deck: 'chance', text: 'Bank pays you a dividend of $50.' })
    expect(s.phase).toBe('endTurn')
  })
  it('draws from the Community Chest deck independently of Chance', () => {
    const s = chest('Bank error')
    expect(s.players[0].cash).toBe(1700)
    expect(s.decks.chance.draw).toHaveLength(CARDS.chance.length)
    expect(s.lastCard?.deck).toBe('communityChest')
  })
  it('draws the full Chance deck, then reshuffles every discard in a repeatable order', () => {
    const initialOrder = [8, 1, 10, 11, 2, 13, 7, 12, 0, 3, 5, 9, 6, 4, 14]
    const reshuffledOrder = [0, 5, 13, 2, 6, 14, 4, 10, 3, 12, 8, 11, 1, 9]
    const initial = createGame(['Ann', 'Bob'], { seed: 12345 })
    const drawChance = (state: GameState) =>
      rollAndMove(
        {
          ...state,
          current: 0,
          phase: 'roll',
          players: state.players.map((p) =>
            p.id === 0 ? { ...p, position: 0, inJail: false, jailAttempts: 0 } : p,
          ),
          dice: null,
          doublesCount: 0,
        },
        [3, 4],
      )

    const afterFullDeck = Array.from({ length: CARDS.chance.length }).reduce<GameState>(
      (state) => drawChance(state as GameState),
      initial as GameState,
    )

    expect(afterFullDeck.decks.chance.draw).toEqual([])
    expect(afterFullDeck.decks.chance.discard).toEqual(initialOrder.filter((id) => id !== 7))
    expect(afterFullDeck.players[0].jailFreeCards).toEqual(['chance'])

    const afterReshuffle = drawChance(afterFullDeck)
    expect(afterReshuffle.lastCard?.text).toBe(CARDS.chance[reshuffledOrder[0]].text)
    expect(afterReshuffle.decks.chance.draw).toEqual(reshuffledOrder.slice(1))
    expect(afterReshuffle.decks.chance.discard).toEqual([reshuffledOrder[0]])
    expect(afterReshuffle.randomState).toBe(2079766646)

    const repeated = Array.from({ length: CARDS.chance.length }).reduce<GameState>(
      (state) => drawChance(state as GameState),
      createGame(['Ann', 'Bob'], { seed: 12345 }) as GameState,
    )
    const repeatedAfterReshuffle = drawChance(repeated)
    expect(repeatedAfterReshuffle.decks.chance).toEqual(afterReshuffle.decks.chance)
    expect(repeatedAfterReshuffle.randomState).toBe(afterReshuffle.randomState)
  })
  it.each([
    ['chance', 0, [3, 4]],
    ['communityChest', 30, [1, 2]],
  ] as const)('reshuffles the %s discard pile when its draw pile is empty', (deck, position, roll) => {
    const discarded = [4, 6]
    const emptied = {
      ...setup(deck, [], position),
      decks: {
        ...createGame(['Ann', 'Bob']).decks,
        [deck]: { draw: [], discard: discarded },
      },
    }
    const again = rollAndMove(emptied, roll)
    const expected = shuffledWithSeed(discarded, emptied.randomState)
    expect(again.lastCard?.text).toBe(CARDS[deck][expected.items[0]].text)
    expect(again.decks[deck].draw).toEqual(expected.items.slice(1))
    expect(again.decks[deck].discard).toEqual([expected.items[0]])
    expect(again.randomState).toBe(expected.seed)
  })
})

describe('money cards', () => {
  it('collects and pays fixed amounts with deck-specific card messages', () => {
    const dividend = chanceFrom('Bank pays you a dividend', 0, [3, 4])
    expect(dividend.players[0].cash).toBe(1550)
    expect(dividend.lastCard?.outcome).toBe('Ann collects $50.')
    expect(dividend.message).not.toContain('rent')

    const fine = chanceFrom('Speeding fine', 0, [3, 4])
    expect(fine.players[0].cash).toBe(1485)
    expect(fine.lastCard?.outcome).toBe('Ann pays $15.')
    expect(fine.message).not.toContain('rent')

    const bankError = chest('Bank error')
    expect(bankError.players[0].cash).toBe(1700)
    expect(bankError.lastCard?.outcome).toBe('Ann collects $200.')
    expect(bankError.message).not.toContain('rent')

    const doctor = chest('Doctor')
    expect(doctor.players[0].cash).toBe(1450)
    expect(doctor.lastCard?.outcome).toBe('Ann pays $50.')
    expect(doctor.message).not.toContain('rent')
  })
  it('records a shortfall owed to the bank', () => {
    const base = setup('chance', ['Speeding fine'], 0)
    const s = rollAndMove({ ...base, players: [{ ...base.players[0], cash: 5 }, base.players[1]] }, [3, 4])
    expect(s.players[0].cash).toBe(0)
    expect(s.debt).toEqual({ debtorId: 0, creditorId: null, amount: 10 })
    expect(s.phase).toBe('debt')
    expect(s.lastCard?.outcome).toBe('Ann owes $15 but can pay only $5 ($10 unpaid).')
    expect(s.message).not.toContain('rent')
  })
  it('collects from every other player (birthday)', () => {
    const s = chest('It is your birthday', {}, 3)
    expect(s.players.map((p) => p.cash)).toEqual([1520, 1490, 1490])
    expect(s.lastCard?.outcome).toBe('Ann collects $10 from each other player.')
    expect(s.message).toContain('Ann collects $10 from each other player.')
    expect(s.message).not.toContain('rent')
    const short = chest('It is your birthday', {
      players: createGame(['Ann', 'Bob', 'Cat']).players.map((p) =>
        p.id === 0 ? { ...p, position: 30 } : p.id === 1 ? { ...p, cash: 3 } : p.id === 2 ? { ...p, cash: 7 } : p,
      ),
    }, 3)
    expect(short.players.map((p) => p.cash)).toEqual([1503, 0, 7])
    expect(short.debt).toEqual({ debtorId: 1, creditorId: 0, amount: 7 })
    expect(short.lastCard?.outcome).toBe('Ann collects $10 from each other player. Bob could not pay $7 to Ann.')
  })
  it('pays every other player (chairman)', () => {
    const s = chanceFrom('You have been elected Chairman', 0, [3, 4], {}, 3)
    expect(s.players.map((p) => p.cash)).toEqual([1400, 1550, 1550])
    expect(s.lastCard?.outcome).toBe('Ann pays $50 to each other player.')
    expect(s.message).toContain('Ann pays $50 to each other player.')
    expect(s.message).not.toContain('rent')
    const short = chanceFrom('You have been elected Chairman', 0, [3, 4], {
      players: createGame(['Ann', 'Bob', 'Cat']).players.map((p) => p.id === 0 ? { ...p, cash: 20 } : p),
    }, 3)
    expect(short.players.map((p) => p.cash)).toEqual([0, 1520, 1500])
    expect(short.debt).toEqual({ debtorId: 0, creditorId: 1, amount: 30 })
    expect(short.lastCard?.outcome).toBe('Ann pays $50 to each other player. Ann could not pay $30 to Bob.')
  })
})

describe('movement cards', () => {
  it('advances to GO and collects salary exactly once', () => {
    const s = chanceFrom('Advance to GO', 0, [3, 4])
    expect(s.players[0].position).toBe(0)
    expect(s.players[0].cash).toBe(1700)
    expect(s.phase).toBe('endTurn')
  })
  it('pays salary when a named space is behind the player, not when ahead', () => {
    const wrap = chanceFrom('Advance to St. Charles', 0, [3, 4])
    expect(wrap.players[0].position).toBe(idx('St. Charles Place'))
    expect(wrap.players[0].cash).toBe(1500) // ahead of Chance (7): no salary
    expect(wrap.phase).toBe('decision')
    const behind = chanceFrom('Advance to Illinois', 15, [3, 4]) // from 22 Chance
    expect(behind.players[0].position).toBe(idx('Illinois Avenue'))
    expect(behind.players[0].cash).toBe(1500)
    const wrapped = chanceFrom('Take a trip to Reading', 15, [3, 4])
    expect(wrapped.players[0].position).toBe(idx('Reading Railroad'))
    expect(wrapped.players[0].cash).toBe(1700)
  })
  it('opens Buy/Pass on an unowned destination and lets the player buy it', () => {
    const s = chanceFrom('Take a walk on the Boardwalk', 0, [3, 4])
    expect(s.phase).toBe('decision')
    expect(buy(s).owners[idx('Boardwalk')]).toBe(0)
  })
  it('charges rent on an owned destination', () => {
    const s = chanceFrom('Take a walk on the Boardwalk', 0, [3, 4], { owners: { [idx('Boardwalk')]: 1 } })
    expect(s.players[0].cash).toBe(1450)
    expect(s.players[1].cash).toBe(1550)
    expect(s.message).toContain('Ann pays Bob $50 rent.')
    expect(s.message).toContain('rent')
    expect(s.phase).toBe('endTurn')
  })
  it('moves to the nearest railroad and pays double rent', () => {
    const rr = idx('Pennsylvania Railroad') // nearest after Chance at 7? 15
    const s = chanceFrom('Advance to the nearest Railroad', 0, [3, 4], { owners: { [rr]: 1 } })
    expect(s.players[0].position).toBe(rr)
    expect(s.players[0].cash).toBe(1450) // 25 x 2
    expect(s.players[1].cash).toBe(1550)
    expect(s.message).toContain('Ann pays Bob $50 rent.')
  })
  it('doubles the rent scaled by railroads owned', () => {
    const rrs = SPACES.map((sp, i) => (sp.type === 'railroad' ? i : -1)).filter((i) => i >= 0)
    const s = chanceFrom('Advance to the nearest Railroad', 0, [3, 4], { owners: { [rrs[1]]: 1, [rrs[0]]: 1 } })
    expect(s.players[0].cash).toBe(1400) // 50 x 2
    expect(s.players[1].cash).toBe(1600)
    expect(s.message).toContain('Ann pays Bob $100 rent.')
  })
  it('wraps to the nearest railroad past GO and pays salary', () => {
    const s = chanceFrom('Advance to the nearest Railroad', 30, [3, 3]) // 36 -> Reading (5)
    expect(s.players[0].position).toBe(idx('Reading Railroad'))
    expect(s.players[0].cash).toBe(1700)
    expect(s.phase).toBe('decision')
  })
  it('moves to the nearest utility and pays 10x the dice', () => {
    const u = idx('Electric Company')
    const s = chanceFrom('Advance to the nearest Utility', 0, [3, 4], { owners: { [u]: 1 } })
    expect(s.players[0].position).toBe(u)
    expect(s.players[0].cash).toBe(1500 - 70)
    expect(s.players[1].cash).toBe(1570)
    expect(s.message).toContain('Ann pays Bob $70 rent.')
  })
  it('charges Income Tax when Go back 3 lands on the tax space', () => {
    const s = chanceFrom('Go back 3', 0, [3, 4]) // Chance 7 -> Income Tax 4
    expect(s.players[0].position).toBe(idx('Income Tax'))
    expect(s.players[0].cash).toBe(1300)
    expect(s.debt).toBeNull()
    expect(s.phase).toBe('endTurn')
  })

  it('opens Buy/Pass when the nearest utility is unowned', () => {
    const s = chanceFrom('Advance to the nearest Utility', 0, [3, 4])
    expect(s.players[0].position).toBe(idx('Electric Company'))
    expect(s.phase).toBe('decision')
  })

  it('goes back three spaces without salary and resolves the destination', () => {
    const s = chanceFrom('Go back 3', 15, [3, 4]) // Chance 22 -> 19 New York Avenue
    expect(s.players[0].position).toBe(idx('New York Avenue'))
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('decision')
  })
  it('go back 3 from the last Chance can land on Community Chest and draw again', () => {
    const base = setup('chance', ['Go back 3'], 29)
    const s = rollAndMove(
      { ...base, decks: { ...base.decks, communityChest: { draw: [cardId('communityChest', 'Bank error')], discard: [] } } },
      [3, 4],
    ) // 29 + 7 = 36 Chance -> 33 Community Chest
    expect(s.players[0].position).toBe(33)
    expect(s.players[0].cash).toBe(1700)
    expect(s.lastCard?.deck).toBe('communityChest')
  })
})

describe('jail cards', () => {
  it('goes directly to Jail without salary', () => {
    const s = chanceFrom('Go to Jail', 30, [3, 3]) // 36 Chance
    expect(s.players[0].position).toBe(JAIL_POSITION)
    expect(s.players[0].inJail).toBe(true)
    expect(s.players[0].cash).toBe(1500)
    expect(s.phase).toBe('endTurn')
    expect(endTurn(s).current).toBe(1)
  })
  it('ends the turn even after doubles', () => {
    const s = chanceFrom('Go to Jail', 34, [1, 1]) // doubles onto Chance 36
    expect(s.players[0].inJail).toBe(true)
    expect(s.phase).toBe('endTurn')
  })
  it('keeps Get Out of Jail Free, removes it from the deck, and returns it when used', () => {
    const held = chest('Get Out of Jail Free')
    const id = cardId('communityChest', 'Get Out of Jail Free')
    expect(held.players[0].jailFreeCards).toEqual(['communityChest'])
    expect(held.decks.communityChest.discard).not.toContain(id)
    expect(held.decks.communityChest.draw).not.toContain(id)

    const jailed: GameState = {
      ...held,
      players: held.players.map((p) => (p.id === 0 ? { ...p, inJail: true, position: JAIL_POSITION } : p)),
      phase: 'jail',
    }
    expect(canUseJailCard(jailed)).toBe(true)
    const freed = useJailCard(jailed)
    expect(freed.players[0].inJail).toBe(false)
    expect(freed.players[0].jailFreeCards).toEqual([])
    expect(freed.decks.communityChest.discard).toEqual([id])
    expect(freed.phase).toBe('roll')
    expect(freed.players[0].cash).toBe(1500)
  })
  it('does nothing without a card', () => {
    const s = { ...setup('chance', [], 0), phase: 'jail' as const }
    expect(canUseJailCard(s)).toBe(false)
    expect(useJailCard(s)).toBe(s)
  })
  it('returns a Chance card to the Chance deck', () => {
    const held = chanceFrom('Get Out of Jail Free', 0, [3, 4])
    expect(held.players[0].jailFreeCards).toEqual(['chance'])
    const freed = useJailCard({ ...held, phase: 'jail' })
    expect(freed.decks.chance.discard).toEqual([cardId('chance', 'Get Out of Jail Free')])
  })
})


describe('multi-player card payment queues', () => {
  it('queues payEach recipients in turn order and resumes the active player after settlement', () => {
    const state = chanceFrom('You have been elected Chairman', 0, [3, 4], {
      current: 1,
      players: createGame(['Ann', 'Bob', 'Cat', 'Dan']).players.map((player) =>
        player.id === 1 ? { ...player, cash: 60 } : player.id === 2 || player.id === 3 ? { ...player, cash: 1500 } : player,
      ),
    }, 4)

    expect(state.current).toBe(1)
    expect(state.debt).toEqual({ debtorId: 1, creditorId: 2, amount: 40 })
    expect(state.pendingPayments).toEqual([
      { debtorId: 1, creditorId: 3, amount: 50 },
      { debtorId: 1, creditorId: 0, amount: 50 },
    ])
    expect(state.players.every((player) => player.cash >= 0)).toBe(true)
  })

  it('queues collectFromEach payers in turn order and advances to the next short payer', () => {
    const state = chest('It is your birthday', {
      current: 1,
      players: createGame(['Ann', 'Bob', 'Cat', 'Dan']).players.map((player) =>
        player.id === 0 ? { ...player, cash: 1500 } :
        player.id === 2 ? { ...player, cash: 3 } :
        player.id === 3 ? { ...player, cash: 4 } : player,
      ),
    }, 4)

    expect(state.debt).toEqual({ debtorId: 2, creditorId: 1, amount: 7 })
    expect(state.pendingPayments).toEqual([
      { debtorId: 3, creditorId: 1, amount: 6 },
      { debtorId: 0, creditorId: 1, amount: 0 },
    ])
    expect(state.players.every((player) => player.cash >= 0)).toBe(true)
  })
})
