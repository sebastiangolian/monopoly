import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildOnGroup, createGame } from '../game/rules'
import { readGameSave, saveGame } from '../game/persistence'
import type { GameState } from '../game/state'
import { usaEdition } from '../editions/usa'
import { getCardText } from '../i18n/cardText'
import { buildingRun } from './buildingRun'
import GameLog, { describeGameEvent, LOG_PAGE_SIZE } from './GameLog'

function memoryStorage() {
  let value: string | null = null
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next },
    removeItem: () => { value = null },
  }
}

describe('localized saved game history', () => {
  it.each([
    ['pl', 'Rozpoczęto grę'],
    ['es', 'Partida iniciada'],
  ] as const)('renders existing structured events in %s after reloading the save', (language, translatedText) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'cardDrawn', deck: 'chance', cardId: 0 },
      ],
    }
    const storage = memoryStorage()

    expect(saveGame(game, storage)).toBe(true)
    const loaded = readGameSave(storage)
    expect(loaded.status).toBe('loaded')
    if (loaded.status !== 'loaded') return

    const markup = renderToStaticMarkup(<GameLog game={loaded.game} language={language} />)
    expect(markup).toContain(translatedText)
    expect(markup).toContain('Ann')
    expect(markup).toContain('Bob')
    expect(markup).toContain(getCardText(usaEdition, 'chance', 0, language))
  })
})


describe('structured game event localization', () => {
  it.each([
    ['en', 'bought'],
    ['pl', 'kupuje'],
    ['es', 'compra'],
  ] as const)('translates property purchase events in %s without changing event data', (language, expected) => {
    const game = createGame(['Ann', 'Bob'])
    const event = {
      id: 2, turn: 1, actorId: 0, type: 'propertyPurchased',
      propertyIndex: 1, price: 60,
    } as const
    const before = JSON.stringify(event)
    const description = describeGameEvent(event, game, language)

    expect(description).toContain(expected)
    expect(description).toContain('Ann')
    expect(description).toContain('60')
    expect(JSON.stringify(event)).toBe(before)
  })

  it('localizes a structured card event and dynamic player data in Polish and Spanish', () => {
    const game = createGame(['Ann', 'Bob'])
    const event = {
      id: 2, turn: 1, actorId: 0, type: 'cardDrawn',
      deck: 'chance', cardId: 0,
    } as const

    const polish = describeGameEvent(event, game, 'pl')
    const spanish = describeGameEvent(event, game, 'es')

    expect(polish).toContain(getCardText(usaEdition, 'chance', 0, 'pl'))
    expect(spanish).toContain(getCardText(usaEdition, 'chance', 0, 'es'))
    expect(polish).not.toContain('Advance to GO')
    expect(spanish).not.toContain('Advance to GO')
    expect(polish).toContain('Ann')
    expect(spanish).toContain('Ann')
  })
  it('keeps Polish edition card wording Polish regardless of UI language', () => {
    const event = {
      id: 2, turn: 1, actorId: 0, type: 'cardDrawn',
      deck: 'chance', cardId: 0,
    } as const
    const polishEdition = createGame(['Ann', 'Bob'], { editionId: 'poland' })
    const europeEdition = createGame(['Ann', 'Bob'], { editionId: 'europe' })

    const polishCard = describeGameEvent(event, polishEdition, 'en')
    const europeanCard = describeGameEvent(event, europeEdition, 'pl')

    expect(polishCard).toContain('Przejdź na START.')
    expect(polishCard).toContain('200\u00a0zł')
    expect(polishCard).not.toContain('€')
    expect(polishCard).not.toContain('Advance to GO')
    expect(europeanCard).toContain('Przejdź na pole START.')
    expect(europeanCard).toContain('200\u00a0€')
    expect(europeanCard).not.toContain('$200')
  })

})

describe('computers in the log', () => {
  const base = createGame(['Human', 'Bot'])
  const roll = { id: 2, turn: 1, actorId: 1, type: 'diceRolled' as const, dice: [2, 3] as const, total: 5, doubles: false, context: 'turn' as const }
  const game = {
    ...base,
    players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    events: [{ id: 1, turn: 1, actorId: null, type: 'gameStarted' as const, playerIds: [0, 1] }, roll],
  }

  it.each([['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const)('have their mark on the piece and a word for screen readers, not signs inside the sentence, in %s', (language, label) => {
    expect(describeGameEvent(roll, game, language)).toMatch(/^Bot [^🤖()]+$/u)
    const markup = renderToStaticMarkup(<GameLog game={game} language={language} />)
    const [newest, start] = markup.split('<li ').slice(1)
    expect(newest).toContain('data-actor="1"')
    expect(newest).toContain(`#2 · ${label}</span>`)
    expect(newest).toContain('computer-mark__head')
    expect(start).toContain(`<span class="sr-only"> ${label}: Bot.</span>`)
    expect(markup).not.toContain('🤖')
  })
})

describe('an entry at a glance', () => {
  const base = createGame(['Ann', 'Bob'])
  const entries = (events: object[]) => renderToStaticMarkup(<GameLog game={{ ...base, events } as typeof base} language="en" />).split('<li ').slice(1)

  it('has the amount from the side of the player whose piece it shows', () => {
    const [mortgage, rent, start] = entries([
      { id: 1, turn: 1, actorId: null, type: 'auction', action: 'started', propertyIndex: 5 },
      { id: 2, turn: 1, actorId: 0, type: 'rentPaid', propertyIndex: 5, debtorId: 0, creditorId: 1, amount: 25, paid: 25, unpaid: 0 },
      { id: 3, turn: 2, actorId: 1, type: 'propertyFinancing', action: 'mortgaged', propertyIndex: 5, amount: 100 },
    ])
    expect(mortgage).toContain('game-log__amount--gain" aria-hidden="true">+$100<')
    expect(rent).toContain('game-log__amount--loss" aria-hidden="true">−$25<')
    expect(start).not.toContain('game-log__amount')
    expect(start).toContain('game-log__table')
  })

  it('shows the number of a turn once, and tells it with every entry', () => {
    const shown = entries([
      { id: 1, turn: 1, actorId: 0, type: 'undone' },
      { id: 2, turn: 2, actorId: 1, type: 'undone' },
      { id: 3, turn: 2, actorId: 1, type: 'undone' },
    ]).map((entry) => [entry.includes('game-log__entry--turn'), /game-log__meta sr-only">Turn \d/.test(entry), /Turn \d/.exec(entry)![0]])
    expect(shown).toEqual([[true, false, 'Turn 2'], [false, true, 'Turn 2'], [true, false, 'Turn 1']])
  })
})

describe('persistent event history and announcement separation', () => {
  it('keeps the complete event list, newest first, without creating a duplicate live region', () => {
    const game = createGame(['Ann', 'Bob'])
    const markup = renderToStaticMarkup(<GameLog game={game} language="en" />)
    expect(markup).toContain('game-log__entries')
    expect(markup).not.toContain('role="status"')
    expect(markup).not.toContain('aria-live=')
  })
})

describe('wording of building events', () => {
  it.each(['en', 'pl', 'es'] as const)('has no doubled words in %s', (language) => {
    const game = createGame(['Ann', 'Bob'])
    for (const action of ['builtHouse', 'builtHotel', 'soldBuilding'] as const) {
      const text = describeGameEvent({ id: 2, turn: 1, actorId: 0, type: 'buildingChanged', action, propertyIndex: 3, previousLevel: 0, nextLevel: 1, amount: 50 }, game, language)
      expect(text).toContain('Baltic Avenue')
      expect(text).not.toMatch(/(^|\s)(\S+)\s\2(\s|$)/)
    }
  })
})

describe('what is owed to the bank', () => {
  const game = createGame(['Ann', 'Bob'])
  const debt = (creditorId: number | null) => ({ id: 9, turn: 1, actorId: 0, type: 'debt', action: 'incurred', debtorId: 0, creditorId, amount: 80 }) as unknown as Parameters<typeof describeGameEvent>[0]

  it.each([
    ['en', 'Ann owes $80 to the bank.', 'Ann owes $80 to Bob.'],
    ['pl', 'Ann musi zapłacić bankowi $80.', 'Ann musi zapłacić graczowi Bob $80.'],
    ['es', 'Ann debe $80 al banco.', 'Ann debe $80 a Bob.'],
  ] as const)('is not said like a debt to a player in %s', (language, bank, player) => {
    expect(describeGameEvent(debt(null), game, language)).toBe(bank)
    expect(describeGameEvent(debt(1), game, language)).toBe(player)
  })
})

describe('a long game', () => {
  const longGame = (count: number): GameState => ({
    ...createGame(['Ann', 'Bob']),
    events: Array.from({ length: count }, (_, index) => ({ id: index + 1, turn: index + 1, actorId: 0, type: 'turnEnded', nextPlayerId: 1, phase: 'roll' as const })),
  })

  it('draws only the newest entries and offers the earlier ones', () => {
    const markup = renderToStaticMarkup(<GameLog game={longGame(LOG_PAGE_SIZE + 40)} />)
    expect(markup.match(/game-log__meta/g)).toHaveLength(LOG_PAGE_SIZE)
    expect(markup).toContain(`#${LOG_PAGE_SIZE + 40}<`)
    expect(markup).toContain('#41<')
    expect(markup).not.toContain('#40<')
    expect(markup).toContain('Show earlier events (40)')
  })

  it('offers nothing when everything is shown', () => {
    expect(renderToStaticMarkup(<GameLog game={longGame(LOG_PAGE_SIZE)} />)).not.toContain('game-log__earlier')
  })
})

describe('a trade in the log', () => {
  const nothing = { cash: 0, properties: [] as number[], jailFreeCards: [] }
  const street = { cash: 0, properties: [39], jailFreeCards: [] }
  const line = (language: 'en' | 'pl' | 'es', offer: typeof nothing, request: typeof nothing) =>
    describeGameEvent({ id: 2, turn: 1, actorId: 1, type: 'trade', action: 'accepted', proposerId: 0, recipientId: 1, offer, request }, createGame(['Ann', 'Bob']), language)

  it('reads naturally when one side gives nothing', () => {
    expect(line('en', street, nothing)).toBe('Trade: Ann gives Boardwalk; Bob gives nothing.')
    expect(line('pl', street, nothing)).toBe('Wymiana: Ann oddaje Boardwalk, Bob nic nie oddaje.')
    expect(line('es', nothing, street)).toBe('Intercambio: Bob entrega Boardwalk; Ann no entrega nada.')
  })
})

describe('houses built with one tap', () => {
  it('are told in one sentence with the whole price', () => {
    const ready = { ...createGame(['Ann', 'Bob']), owners: { 6: 0, 8: 0, 9: 0 } }
    const game = buildOnGroup(ready, 6)
    const last = game.events!.at(-1)!
    expect(describeGameEvent(last, game, 'en', game.events)).toBe('Ann built houses on Oriental Avenue, Vermont Avenue, and Connecticut Avenue ($150).')
    expect(describeGameEvent(last, game, 'pl', game.events)).toBe('Ann buduje domy na polach Oriental Avenue, Vermont Avenue i Connecticut Avenue ($150).')
    expect(describeGameEvent(last, game, 'es', game.events)).toBe('Ann construye casas en Oriental Avenue, Vermont Avenue y Connecticut Avenue ($150).')
    // The log keeps an entry for every street.
    expect(describeGameEvent(last, game, 'pl')).toBe('Ann buduje dom na polu Connecticut Avenue ($50).')
    const twice = buildOnGroup(game, 6)
    expect(buildingRun(twice.events!, twice.events!.at(-1)!)).toHaveLength(3)
  })
})

describe('the number of events', () => {
  it.each([[1, 'zdarzenie'], [3, 'zdarzenia'], [5, 'zdarzeń'], [12, 'zdarzeń'], [22, 'zdarzenia']])('is counted in Polish: %i %s', (count, word) => {
    const base = createGame(['Ann', 'Bob'])
    const events = Array.from({ length: count }, (_, index) => ({ id: index + 1, turn: 1, actorId: 0, type: 'diceRolled' as const, dice: [1, 2] as [number, number], total: 3, doubles: false, context: 'turn' as const }))
    expect(renderToStaticMarkup(<GameLog game={{ ...base, events }} language="pl" />)).toContain(`<span>${count} ${word}</span>`)
  })
})
