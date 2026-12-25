import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, rollAndMove } from './rules'
import { advanceComputerState, getComputerActorId } from './ai/driver'
import { DEFAULT_EDITION_ID, getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import {
  adoptSaveFromElsewhere,
  GAME_SAVE_KEY,
  GAME_SAVE_VERSION,
  isEarlierMoment,
  isSameMoment,
  keepGameSave,
  readGameSave,
  removeGameSave,
  saveGame,
} from './persistence'
import type { GameState } from './state'

function memoryStorage(initial?: string) {
  let value = initial ?? null
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, next: string) => { value = next }),
    removeItem: vi.fn(() => { value = null }),
    value: () => value,
  }
}

describe('game persistence', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([5, 6])('keeps a game with %s players', (count) => {
    const storage = memoryStorage()
    const game = createGame(Array.from({ length: count }, (_, seat) => `Player ${seat + 1}`), { seed: 1 })
    expect(new Set(game.players.map(({ color }) => color)).size).toBe(count)
    expect(saveGame(game, storage)).toBe(true)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { players: game.players } })
  })


  it.each(['usa', 'europe', 'poland'] as const)('migrates version 1 %s saves by defaulting every player to human', (editionId) => {
    const game = createGame(['Ann', 'Bob', 'Cara'], { editionId })
    const legacyPlayers = game.players.map(({ controller: _controller, difficulty: _difficulty, ...player }) => player)
    const legacyGame = { ...game, players: legacyPlayers }
    const storage = memoryStorage(JSON.stringify({ version: 1, game: legacyGame }))
    const loaded = readGameSave(storage)

    expect(loaded.status).toBe('loaded')
    if (loaded.status === 'loaded') {
      expect(loaded.game.players.map(({ controller, difficulty }) => ({ controller, difficulty }))).toEqual([
        { controller: 'human', difficulty: null },
        { controller: 'human', difficulty: null },
        { controller: 'human', difficulty: null },
      ])
      expect(loaded.game.editionId).toBe(editionId)
      expect(loaded.game.players.map(({ name, cash, position }) => ({ name, cash, position }))).toEqual(
        game.players.map(({ name, cash, position }) => ({ name, cash, position })),
      )
    }
  })

  it('persists and resumes computer controllers and their difficulty', () => {
    const game = createGame(['Ann', 'Computer'])
    const computerGame: GameState = {
      ...game,
      players: game.players.map((player) => player.id === 1
        ? { ...player, controller: 'computer', difficulty: 'hard' }
        : player),
    }
    const storage = memoryStorage()

    expect(saveGame(computerGame, storage)).toBe(true)
    const serialized = JSON.parse(storage.value()!)
    expect(serialized.version).toBe(2)
    expect(serialized.game.players[1]).toMatchObject({ controller: 'computer', difficulty: 'hard' })
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game: computerGame })
  })

  it.each([
    { controller: 'robot', difficulty: null },
    { controller: 'computer', difficulty: 'expert' },
    { controller: 'human', difficulty: 3 },
  ])('rejects invalid controller metadata: %j', ({ controller, difficulty }) => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      players: createGame(['Ann', 'Bob']).players.map((player, index) => index === 1
        ? { ...player, controller, difficulty }
        : player),
    }
    expect(saveGame(game as unknown as GameState, memoryStorage())).toBe(false)
    const loaded = readGameSave(memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      game,
    })))
    if (controller === 'human') {
      expect(loaded.status).toBe('loaded')
      if (loaded.status === 'loaded') expect(loaded.game.players[1].difficulty).toBeNull()
    } else {
      expect(loaded).toEqual({ status: 'invalid' })
    }
  })

  it('migrates legacy medium computer difficulty to normal when resuming', () => {
    const base = createGame(['Human', 'Computer'])
    const legacyGame = {
      ...base,
      players: base.players.map((player, index) => index === 1
        ? { ...player, controller: 'computer', difficulty: 'medium' }
        : player),
    }
    const storage = memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      appVersion: __APP_VERSION__,
      game: legacyGame,
    }))

    const loaded = readGameSave(storage)
    expect(loaded.status).toBe('loaded')
    if (loaded.status === 'loaded') {
      expect(loaded.game.players.map(({ controller, difficulty }) => ({ controller, difficulty }))).toEqual([
        { controller: 'human', difficulty: null },
        { controller: 'computer', difficulty: 'normal' },
      ])
    }
  })

  it('defaults legacy computer seats without a difficulty to normal and clears human difficulty', () => {
    const base = createGame(['Human', 'Computer'])
    const legacyGame = {
      ...base,
      players: base.players.map((player, index) => index === 0
        ? { ...player, difficulty: 'hard' }
        : { ...player, controller: 'computer', difficulty: null }),
    }
    const loaded = readGameSave(memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      game: legacyGame,
    })))
    expect(loaded.status).toBe('loaded')
    if (loaded.status === 'loaded') {
      expect(loaded.game.players.map(({ controller, difficulty }) => ({ controller, difficulty }))).toEqual([
        { controller: 'human', difficulty: null },
        { controller: 'computer', difficulty: 'normal' },
      ])
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('round-trips mixed player controllers for the %s edition', (editionId) => {
    const base = createGame(['Human A', 'Bot A', 'Human B', 'Bot B'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player, index) => ({
        ...player,
        controller: index % 2 === 0 ? 'human' : 'computer',
        difficulty: index % 2 === 0 ? null : 'normal',
      })),
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    const loaded = readGameSave(storage)
    expect(loaded).toEqual({ status: 'loaded', game })
    if (loaded.status === 'loaded') {
      expect(loaded.game.editionId).toBe(editionId)
      expect(loaded.game.players.map(({ controller, difficulty }) => ({ controller, difficulty }))).toEqual([
        { controller: 'human', difficulty: null },
        { controller: 'computer', difficulty: 'normal' },
        { controller: 'human', difficulty: null },
        { controller: 'computer', difficulty: 'normal' },
      ])
    }
  })

  it('writes a versioned save and restores the complete game state', () => {
    const game = createGame(['Ann', 'Bob'])
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith(
      GAME_SAVE_KEY,
      JSON.stringify({ version: GAME_SAVE_VERSION, appVersion: __APP_VERSION__, game: { ...game, events: game.events ?? [] } }),
    )
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game })
  })

  it.each(['usa', 'europe', 'poland'])('serializes and restores the %s edition', (editionId) => {
    const game = createGame(['Ann', 'Bob'], { editionId })
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    const serialized = JSON.parse(storage.value()!)
    expect(serialized.game.editionId).toBe(editionId)
    const loaded = readGameSave(storage)
    expect(loaded).toEqual({ status: 'loaded', game })
    if (loaded.status === 'loaded') {
      const edition = getEdition(loaded.game.editionId)
      expect(edition.spaces[0]).toEqual(getEdition(editionId).spaces[0])
      expect(formatCurrency(1500, edition, 'en')).toBe(
        editionId === 'usa' ? '$1,500' : editionId === 'europe' ? '1.500\u00a0€' : '1\u00a0500\u00a0zł',
      )
    }
  })


  it.each([null, '', 1, false])('rejects an invalid saved app version: %s', (appVersion) => {
    const storage = memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      appVersion,
      game: createGame(['Ann', 'Bob']),
    }))
    expect(readGameSave(storage)).toEqual({ status: 'invalid' })
  })

  it('loads Stage 18 saves without app version metadata or event history and preserves progress', () => {
    const base = createGame(['Ann', 'Bob'])
    const legacyGame = {
      ...base,
      players: base.players.map((player, index) => index === 0
        ? { ...player, cash: player.cash - 125, position: 7 }
        : player),
      current: 1,
      message: 'Legacy progress',
    } as Record<string, unknown>
    delete legacyGame.events
    const storage = memoryStorage(JSON.stringify({ version: 1, game: legacyGame }))

    expect(readGameSave(storage)).toEqual({
      status: 'loaded',
      game: { ...legacyGame, editionId: DEFAULT_EDITION_ID, events: [] },
    })
  })

  it('migrates saves without an edition id to the USA default', () => {
    const legacyGame = { ...createGame(['Ann', 'Bob']) } as Record<string, unknown>
    delete legacyGame.editionId
    const storage = memoryStorage(JSON.stringify({ version: GAME_SAVE_VERSION, game: legacyGame }))
    const loaded = readGameSave(storage)
    expect(loaded.status).toBe('loaded')
    if (loaded.status === 'loaded') {
      expect(loaded.game.editionId).toBe(DEFAULT_EDITION_ID)
      expect(formatCurrency(1500, getEdition(loaded.game.editionId), 'en')).toBe('$1,500')
    }
  })

  it('rejects saves that reference an unregistered edition', () => {
    const game = { ...createGame(['Ann', 'Bob']), editionId: 'atlantis' }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(false)
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(readGameSave(memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      game,
    })))).toEqual({ status: 'invalid' })
  })

  it('round-trips an ordered event history with the saved game', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [3, 4], total: 7, doubles: false, context: 'turn' },
        { id: 3, turn: 1, actorId: 0, type: 'playerMoved', from: 0, to: 7, steps: 7, viaCard: false, passedGo: false, salary: 0 },
      ],
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game })
  })

  it('round-trips language-independent card event data', () => {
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
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game })
  })

  it('migrates legacy card event display strings to stable card ids', () => {
    const base = createGame(['Ann', 'Bob'])
    const legacyEvent = {
      id: 2, turn: 1, actorId: 0, type: 'cardDrawn',
      deck: 'chance', cardText: 'Advance to GO. Collect $200.', outcome: 'moveTo',
    }
    const game = { ...base, events: [...(base.events ?? []), legacyEvent] }
    const storage = memoryStorage(JSON.stringify({ version: GAME_SAVE_VERSION, game }))
    const loaded = readGameSave(storage)
    expect(loaded.status).toBe('loaded')
    if (loaded.status === 'loaded') {
      expect(loaded.game.events?.at(-1)).toMatchObject({
        type: 'cardDrawn', deck: 'chance', cardId: 0,
      })
      expect(loaded.game.events?.at(-1)).not.toHaveProperty('cardText')
      expect(loaded.game.events?.at(-1)).not.toHaveProperty('outcome')
    }
  })

  it('loads Stage 18 version 1 saves without events and initializes an empty history', () => {
    const legacyGame = { ...createGame(['Ann', 'Bob']) } as Record<string, unknown>
    delete legacyGame.events
    const storage = memoryStorage(JSON.stringify({ version: 1, game: legacyGame }))
    expect(readGameSave(storage)).toEqual({
      status: 'loaded',
      game: { ...legacyGame, events: [] },
    })
  })

  it.each([
    { label: 'non-sequential event ids', events: [
      { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
      { id: 3, turn: 1, actorId: 0, type: 'diceRolled', dice: [2, 5], total: 7, doubles: false, context: 'turn' },
    ] },
    { label: 'invalid player references', events: [
      { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
      { id: 2, turn: 1, actorId: 9, type: 'diceRolled', dice: [2, 5], total: 7, doubles: false, context: 'turn' },
    ] },
    { label: 'invalid dice totals', events: [
      { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
      { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [2, 5], total: 8, doubles: false, context: 'turn' },
    ] },
  ])('never writes an invalid event history and reads the game without it: $label', ({ events }) => {
    const game = { ...createGame(['Ann', 'Bob']), events } as unknown as GameState
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(false)
    expect(storage.setItem).not.toHaveBeenCalled()
    const restored = readGameSave(memoryStorage(JSON.stringify({ version: GAME_SAVE_VERSION, game })))
    expect(restored).toMatchObject({ status: 'loaded', game: { players: game.players, events: [] } })
    if (restored.status === 'loaded') expect(saveGame(restored.game, storage)).toBe(true)
  })

  it('preserves the full progressed state, including an outstanding trade offer', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'trade',
      current: 1,
      owners: { 1: 0 },
      trade: {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 100, properties: [1], jailFreeCards: [] },
        request: { cash: 50, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
      message: 'Pending offer',
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game })
  })


  it.each([
    {
      label: 'duplicate Jail Free cards in the offer',
      patch: (game: GameState): GameState => ({
        ...game,
        trade: { ...game.trade!, offer: { ...game.trade!.offer, jailFreeCards: ['chance', 'chance'] } },
      }),
    },
    {
      label: 'duplicate Jail Free cards in the request',
      patch: (game: GameState): GameState => ({
        ...game,
        trade: { ...game.trade!, request: { ...game.trade!.request, jailFreeCards: ['communityChest', 'communityChest'] } },
      }),
    },
    {
      label: 'a Jail Free card not held by the proposer',
      patch: (game: GameState): GameState => ({
        ...game,
        trade: { ...game.trade!, offer: { ...game.trade!.offer, jailFreeCards: ['chance'] } },
      }),
    },
  ])('rejects invalid trade assets: $label', ({ patch }) => {
    const base = createGame(['Ann', 'Bob'])
    const validTrade: GameState = {
      ...base,
      phase: 'trade',
      current: 1,
      trade: {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    const invalidGame = patch(validTrade)
    const storage = memoryStorage()
    expect(saveGame(invalidGame, storage)).toBe(false)
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(readGameSave(memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      game: invalidGame,
    })))).toEqual({ status: 'invalid' })
  })

  it('rejects a trade offering the same property on both sides', () => {
    const game: GameState = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade',
      current: 1,
      owners: { 1: 0 },
      trade: {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 0, properties: [1], jailFreeCards: [] },
        request: { cash: 0, properties: [1], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(saveGame(game, memoryStorage())).toBe(false)
  })

  it.each([
    {
      phase: 'debt' as const,
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
      debtResumePhase: 'roll' as const,
    },
    {
      phase: 'auction' as const,
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' as const }, { playerId: 1, status: 'active' as const }],
        turnOrder: [0, 1],
        currentBidderId: 1,
        currentBid: 0,
        highestBidderId: null,
      },
    },
  ])('round-trips an intermediate $phase state', (patch) => {
    const game = { ...createGame(['Ann', 'Bob']), ...patch } as GameState
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    expect(readGameSave(storage)).toEqual({ status: 'loaded', game })
  })

  it.each([
    {
      phase: 'decision' as const,
      patch: (base: GameState): GameState => ({ ...base, current: 1, phase: 'decision', dice: [2, 3] }),
      expectedActor: 1,
    },
    {
      phase: 'debt' as const,
      patch: (base: GameState): GameState => ({
        ...base, current: 0, phase: 'debt',
        debt: { debtorId: 1, creditorId: 0, amount: 25 },
        debtResumePhase: 'roll', pendingPayments: [], debtContinuation: null,
      }),
      expectedActor: 1,
    },
    {
      phase: 'auction' as const,
      patch: (base: GameState): GameState => ({
        ...base, current: 0, phase: 'auction',
        auction: {
          propertyIndex: 1,
          participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
          turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
        },
      }),
      expectedActor: 1,
    },
    {
      phase: 'trade' as const,
      patch: (base: GameState): GameState => ({
        ...base, current: 0, phase: 'trade',
        trade: {
          proposerId: 0, recipientId: 1,
          offer: { cash: 0, properties: [], jailFreeCards: [] },
          request: { cash: 0, properties: [], jailFreeCards: [] },
          resumePhase: 'roll',
        },
      }),
      expectedActor: 1,
    },
  ])('restores the active computer decision and actor after reloading during $phase', ({ patch, expectedActor }) => {
    const base = createGame(['Human', 'Bot'])
    const game: GameState = {
      ...patch(base),
      players: base.players.map((player, index) => index === 1
        ? { ...player, controller: 'computer', difficulty: 'normal' }
        : player),
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)

    const restored = readGameSave(storage)
    expect(restored).toEqual({ status: 'loaded', game })
    if (restored.status === 'loaded') {
      expect(restored.game.phase).toBe(game.phase)
      expect(getComputerActorId(restored.game)).toBe(expectedActor)
    }
  })

  it('persists each completed computer action before the next action can be recovered', () => {
    const base = createGame(['Human', 'Bot'])
    const game: GameState = {
      ...base,
      current: 1,
      players: base.players.map((player, index) => index === 1
        ? { ...player, controller: 'computer', difficulty: 'normal' }
        : player),
    }
    const next = advanceComputerState(game, () => 0)
    expect(next).not.toBe(game)
    const storage = memoryStorage()

    expect(saveGame(next, storage)).toBe(true)
    const restored = readGameSave(storage)
    expect(restored).toEqual({ status: 'loaded', game: next })
    if (restored.status === 'loaded') {
      expect(restored.game.events?.map((event) => event.id)).toEqual(next.events?.map((event) => event.id))
      expect(restored.game.phase).toBe(next.phase)
      expect(restored.game.current).toBe(next.current)

      const resumedNext = advanceComputerState(restored.game, () => 0)
      const resumedIds = resumedNext.events?.map((event) => event.id) ?? []
      expect(resumedIds.length).toBeGreaterThan(restored.game.events?.length ?? 0)
      expect(new Set(resumedIds).size).toBe(resumedIds.length)
    }
  })

  it('distinguishes an unsupported save version', () => {
    const storage = memoryStorage(JSON.stringify({ version: GAME_SAVE_VERSION + 1, game: createGame(['Ann', 'Bob']) }))
    expect(readGameSave(storage)).toEqual({ status: 'unsupported-version' })
  })

  it('rejects malformed JSON and invalid envelopes or game structures', () => {
    expect(readGameSave(memoryStorage('{broken json'))).toEqual({ status: 'invalid' })
    for (const value of [
      null,
      {},
      { version: GAME_SAVE_VERSION },
      { version: GAME_SAVE_VERSION, game: { players: [] } },
      { version: GAME_SAVE_VERSION, game: { ...createGame(['Ann', 'Bob']), current: 99 } },
    ]) {
      expect(readGameSave(memoryStorage(JSON.stringify(value)))).toEqual({ status: 'invalid' })
    }
  })

  it('returns missing when there is no saved item', () => {
    expect(readGameSave(memoryStorage())).toEqual({ status: 'missing' })
  })

  it('contains storage read, write and remove failures', () => {
    const storage = {
      getItem: vi.fn(() => { throw new Error('read denied') }),
      setItem: vi.fn(() => { throw new Error('quota exceeded') }),
      removeItem: vi.fn(() => { throw new Error('remove denied') }),
    }
    expect(readGameSave(storage)).toEqual({ status: 'unavailable' })
    expect(saveGame(createGame(['Ann', 'Bob']), storage)).toBe(false)
    expect(removeGameSave(storage)).toBe(false)
  })

  it('contains an unavailable localStorage getter', () => {
    vi.stubGlobal('window', Object.defineProperty({}, 'localStorage', {
      get() { throw new Error('storage blocked') },
    }))
    expect(readGameSave()).toEqual({ status: 'unavailable' })
    expect(saveGame(createGame(['Ann', 'Bob']))).toBe(false)
    expect(removeGameSave()).toBe(false)
  })

  it('removes an existing save', () => {
    const storage = memoryStorage('saved')
    expect(removeGameSave(storage)).toBe(true)
    expect(storage.removeItem).toHaveBeenCalledWith(GAME_SAVE_KEY)
    expect(storage.value()).toBeNull()
  })
})

describe('per-player difficulty save compatibility', () => {
  it('round-trips different difficulties for multiple computer seats independently', () => {
    const base = createGame(['Human', 'Easy bot', 'Normal bot', 'Hard bot'])
    const game: GameState = {
      ...base,
      players: base.players.map((player, index) => ({
        ...player,
        controller: index === 0 ? 'human' as const : 'computer' as const,
        difficulty: index === 1 ? 'easy' as const : index === 2 ? 'normal' as const : index === 3 ? 'hard' as const : null,
      })),
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    const resumed = readGameSave(storage)
    expect(resumed).toEqual({ status: 'loaded', game })
    if (resumed.status === 'loaded') {
      expect(resumed.game.players.map(({ difficulty }) => difficulty)).toEqual([
        null, 'easy', 'normal', 'hard',
      ])
    }
  })

  it.each([
    { controller: 'computer', difficulty: null },
    { controller: 'human', difficulty: 'easy' },
    { controller: 'human', difficulty: 'normal' },
    { controller: 'human', difficulty: 'hard' },
  ])('rejects non-canonical difficulty metadata in a current save: %j', ({ controller, difficulty }) => {
    const base = createGame(['Human', 'Bot'])
    const game = {
      ...base,
      players: base.players.map((player, index) => index === 1
        ? { ...player, controller, difficulty }
        : player),
    }
    expect(saveGame(game as unknown as GameState, memoryStorage())).toBe(false)
  })

  it('migrates medium independently on multiple legacy computer seats while retaining Easy and Hard', () => {
    const base = createGame(['Human', 'Easy', 'Medium', 'Hard'])
    const game = {
      ...base,
      players: base.players.map((player, index) => index === 0
        ? { ...player }
        : {
          ...player,
          controller: 'computer',
          difficulty: (['easy', 'medium', 'hard'] as const)[index - 1],
        }),
    }
    const resumed = readGameSave(memoryStorage(JSON.stringify({
      version: GAME_SAVE_VERSION,
      game,
    })))
    expect(resumed.status).toBe('loaded')
    if (resumed.status === 'loaded') {
      expect(resumed.game.players.map(({ controller, difficulty }) => ({ controller, difficulty }))).toEqual([
        { controller: 'human', difficulty: null },
        { controller: 'computer', difficulty: 'easy' },
        { controller: 'computer', difficulty: 'normal' },
        { controller: 'computer', difficulty: 'hard' },
      ])
    }
  })
})

describe('every reachable snapshot can be saved', () => {
  it('saves and restores a game after a backward card move (Go back 3 spaces)', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      players: base.players.map((player, index) => (index === 0 ? { ...player, position: 4 } : player)),
      events: [
        { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
        { id: 2, turn: 1, actorId: 0, type: 'playerMoved', from: 7, to: 4, steps: -3, viaCard: true, passedGo: false, salary: 0 },
      ],
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    const restored = readGameSave(storage)
    expect(restored.status).toBe('loaded')
    expect(restored.status === 'loaded' && restored.game.events?.[1]).toMatchObject({ type: 'playerMoved', steps: -3 })
  })

  it('saves a game right after the third doubles sends the player to Jail', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      doublesCount: 3,
      players: base.players.map((player, index) => (index === 0 ? { ...player, position: 10, inJail: true } : player)),
    }
    const storage = memoryStorage()
    expect(saveGame(game, storage)).toBe(true)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { doublesCount: 3 } })
  })

  it('saves a Jail bail debt that resumes through its continuation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: null, amount: 13 },
      debtResumePhase: null,
      debtContinuation: { type: 'jailBail', dice: [4, 5] },
      players: base.players.map((player, index) => (index === 0 ? { ...player, cash: 0, position: 10, inJail: true, jailAttempts: 3 } : player)),
    }
    expect(saveGame(game, memoryStorage())).toBe(true)
  })

  it('saves a bank auction of a bankrupt player\'s mortgaged property, but not an unowned mortgage outside it', () => {
    const base = createGame(['Ann', 'Bob', 'Cid'])
    const auctioned: GameState = {
      ...base,
      phase: 'auction',
      current: 1,
      mortgaged: [5, 6],
      bankAuctionQueue: { propertyIndices: [6], resumePhase: 'roll' },
      auction: { propertyIndex: 5, participants: [{ playerId: 1, status: 'active' }, { playerId: 2, status: 'active' }], turnOrder: [1, 2], currentBidderId: 1, currentBid: 0, highestBidderId: null },
      bankruptcyOrder: [0],
      players: base.players.map((player, index) => (index === 0 ? { ...player, cash: 0, position: -1, bankrupt: true } : player)),
    }
    expect(saveGame(auctioned, memoryStorage())).toBe(true)
    expect(saveGame({ ...auctioned, mortgaged: [5, 6, 8] }, memoryStorage())).toBe(false)
  })

  it('saves every snapshot of simulated computer games in all editions', () => {
    const failures: string[] = []
    // Serializes like real storage but keeps nothing, so thousands of snapshots stay cheap.
    const discardingStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
    for (const editionId of ['usa', 'europe', 'poland']) {
      // Seeds 2, 3, 15 and 16 reach three doubles, a Jail bail debt and a bank auction of mortgaged property.
      for (const seed of [1, 2, 3, 15, 16]) {
        let state = seed
        const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32 }
        const base = createGame(['A', 'B', 'C', 'D'], { editionId, seed })
        let game: GameState = { ...base, players: base.players.map((player) => ({ ...player, controller: 'computer' as const, difficulty: 'normal' as const })) }
        for (let step = 0; step < 1000 && game.phase !== 'gameOver'; step++) {
          const next = advanceComputerState(game, random)
          if (next === game) break
          game = next
          if (!saveGame(game, discardingStorage)) {
            failures.push(`${editionId} seed ${seed} step ${step} phase ${game.phase} last event ${JSON.stringify(game.events?.at(-1))}`)
            break
          }
        }
      }
    }
    expect(failures).toEqual([])
  }, 60_000)
})

describe('a save written by another window', () => {
  const start = createGame(['Ann', 'Bob'], { seed: 7 })
  const later = rollAndMove(start, [1, 2])
  function stubStorage(raw: string | null) {
    const store = { value: raw }
    vi.stubGlobal('window', { localStorage: {
      getItem: () => store.value,
      setItem: (_key: string, next: string) => { store.value = next },
      removeItem: () => { store.value = null },
    } })
    return store
  }
  afterEach(() => vi.unstubAllGlobals())

  it('tells an earlier moment of the same game from another game', () => {
    expect(isEarlierMoment(start, later)).toBe(true)
    // The clock of a game with a time limit goes on without an event.
    expect(isSameMoment(later, { ...later, playedMs: 5000 })).toBe(true)
    expect(isSameMoment(start, later)).toBe(false)
    expect(isEarlierMoment(later, start)).toBe(false)
    expect(isEarlierMoment(createGame(['Ann', 'Bob'], { seed: 8 }), later)).toBe(false)
    expect(isEarlierMoment(createGame(['Ann', 'Cid'], { seed: 7 }), later)).toBe(false)
  })

  it('leaves a save alone that this version cannot read', () => {
    const store = stubStorage(null)
    saveGame(later)
    store.value = '{"version":99,"game":{}}'
    expect(adoptSaveFromElsewhere(later)).toBeNull()
    expect(keepGameSave(later)).toBe(true)
    expect(store.value).toBe('{"version":99,"game":{}}')
  })

  it('takes over a newer game and replaces an older one', () => {
    const store = stubStorage(null)
    saveGame(later)
    const newer = store.value!
    saveGame(start)
    const older = store.value!
    store.value = newer
    expect(adoptSaveFromElsewhere(start)?.events).toHaveLength(later.events!.length)
    store.value = older
    expect(adoptSaveFromElsewhere(later)).toBeNull()
    expect(JSON.parse(store.value!).game.events).toHaveLength(later.events!.length)
  })
})

describe('a log that started again', () => {
  const started = { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] }
  const rolled = { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [4, 6], total: 10, doubles: false, context: 'turn' }
  const ended = { id: 3, turn: 1, actorId: 0, type: 'turnEnded', nextPlayerId: 1 }
  const withLog = (events: unknown[]) => ({ ...createGame(['Ann', 'Bob']), randomState: 7, events }) as unknown as GameState

  it('is no earlier moment only because one event is the same', () => {
    const full = withLog([started, rolled, ended, { ...rolled, id: 4, turn: 2, actorId: 1 }])
    expect(isEarlierMoment(withLog([started, rolled, ended]), full)).toBe(true)
    expect(isEarlierMoment(withLog([{ ...rolled, id: 1 }, { ...rolled, id: 2, dice: [1, 2], total: 3 }, ended]), full)).toBe(false)
  })

  it('does not reject a save whose log is not a list', () => {
    const game = { ...createGame(['Ann', 'Bob']), events: null }
    expect(readGameSave(memoryStorage(JSON.stringify({ version: GAME_SAVE_VERSION, game })))).toMatchObject({ status: 'loaded', game: { events: [] } })
  })
})
