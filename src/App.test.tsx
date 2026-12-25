import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as persistence from './game/persistence'
import { createGame } from './game/rules'

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, useState: vi.fn(actual.useState), useEffect: vi.fn(), useLayoutEffect: vi.fn(), useRef: vi.fn((initial) => ({ current: initial })) }
})

// App is called as a plain function here, so hooks that are not mocked above cannot run.
vi.mock('./components/usePhoneLayout', () => ({ usePhoneLayout: () => false }))
vi.mock('./components/useWindowVisible', () => ({ useWindowVisible: () => true, useLeadingWindow: () => true }))

vi.mock('./components/Setup', async () => {
  const React = await import('react')
  return {
    default: (props: { onStart: (names: string[], controllers: string[]) => void }) =>
      React.createElement('button', { type: 'button', onClick: () => props.onStart(['Ann', 'Bob'], ['human', 'human']) }, 'Start game'),
  }
})

function findElement(
  node: React.ReactNode,
  predicate: (element: React.ReactElement<any>) => boolean,
): React.ReactElement<any> | undefined {
  let found: React.ReactElement<any> | undefined
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement(child) || found) return
    const element = child as React.ReactElement<any>
    if (predicate(element)) {
      found = element
      return
    }
    found = findElement(element.props.children, predicate)
  })
  return found
}

function mockStateHooks() {
  const setters: ReturnType<typeof vi.fn>[] = []
  vi.mocked(React.useState).mockImplementation(((initial: unknown) => {
    const value = typeof initial === 'function' ? (initial as () => unknown)() : initial
    const setter = vi.fn()
    setters.push(setter)
    return [value, setter]
  }) as never)
  return setters
}

describe('App saved-game startup', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.mocked(React.useEffect).mockReset() })
  it('offers resume and a new game, and restores the complete saved state', () => {
    const game = createGame(['Ann', 'Bob'])
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'loaded', game })
    const setters = mockStateHooks()
    const tree = App()
    const markup = renderToStaticMarkup(tree)

    expect(markup).toContain('Saved game found')
    expect(markup).toContain('Resume game')
    expect(markup).toContain('New game')
    findElement(tree, (element) => element.type === 'button' && element.props.children === 'Resume game')?.props.onClick()
    expect(setters[4]).toHaveBeenCalledWith(game)
    expect(setters[7]).toHaveBeenCalledWith(null)
  })

  it('keeps the save when New game is selected, until the new game starts', () => {
    const game = createGame(['Ann', 'Bob'])
    const remove = vi.spyOn(persistence, 'removeGameSave').mockReturnValue(true)
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'loaded', game })
    const setters = mockStateHooks()
    const tree = App()
    findElement(tree, (element) => element.type === 'button' && element.props.children === 'New game')?.props.onClick()
    expect(remove).not.toHaveBeenCalled()
    expect(setters[7]).not.toHaveBeenCalled()
    expect(setters[8]).toHaveBeenCalledWith(true)
  })

  it('starts a new game from the setup screen when no save exists', () => {
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'missing' })
    const setters = mockStateHooks()
    const tree = App()
    findElement(tree, (element) => typeof element.props.onStart === 'function')?.props.onStart(['Ann', 'Bob'], ['human', 'human'])
    expect(setters[4]).toHaveBeenCalledWith(expect.objectContaining({
      players: expect.arrayContaining([expect.objectContaining({ name: 'Ann' })]),
    }))
  })

  it.each([
    [{ status: 'invalid' }, 'The saved game is damaged.'],
    [{ status: 'unsupported-version' }, 'incompatible version'],
    [{ status: 'unavailable' }, 'unavailable in this browser'],
  ] as const)('falls back to new-game setup with a clear message for %s', (result, message) => {
    vi.spyOn(persistence, 'readGameSave').mockReturnValue(result as persistence.GameSaveReadResult)
    mockStateHooks()
    const markup = renderToStaticMarkup(App())
    expect(markup).toContain('Start game')
    expect(markup).toContain(message)
  })
})

describe('App computer-turn autosave ordering', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.mocked(React.useLayoutEffect).mockReset()
  })

  it('saves each committed game snapshot in a layout effect before the passive AI scheduler', () => {
    const game = createGame(['Ann', 'Bot'])
    const save = vi.spyOn(persistence, 'saveGame').mockReturnValue(true)
    let index = 0
    vi.mocked(React.useState).mockImplementation(((initial: unknown) => {
      const current = index++
      const value = current === 4 ? game : typeof initial === 'function' ? (initial as () => unknown)() : initial
      return [value, vi.fn()]
    }) as never)
    const layoutEffects: (() => void)[] = []
    vi.mocked(React.useLayoutEffect).mockImplementation(((effect: () => void) => {
      layoutEffects.push(effect)
    }) as never)

    App()
    expect(layoutEffects.length).toBeGreaterThan(0)
    layoutEffects[0]()

    expect(save).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledWith(game)
  })
})

describe('App language integration', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.mocked(React.useEffect).mockReset() })

  it('passes language changes from the header into the running application state', () => {
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'missing' })
    const setters = mockStateHooks()
    const tree = App()
    const header = findElement(tree, (element) => typeof element.props.onLanguageChange === 'function')
    expect(header).toBeDefined()
    header?.props.onLanguageChange('es')
    expect(setters[0]).toHaveBeenCalledWith('es')
  })

  it('updates the document language and persists the selected language', () => {
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'missing' })
    mockStateHooks()
    const setItem = vi.fn()
    vi.stubGlobal('document', { documentElement: { lang: 'en' } })
    vi.stubGlobal('window', { localStorage: { setItem }, addEventListener: vi.fn() })
    vi.mocked(React.useEffect).mockImplementation(((effect: () => void) => effect()) as never)

    App()

    expect(document.documentElement.lang).toBe('en')
    expect(setItem).toHaveBeenCalledWith('monopoly-language', 'en')
  })
  it('keeps saved gameplay state untouched when changing language before resuming', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      events: [
        { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
      ],
    } as unknown as ReturnType<typeof createGame>
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'loaded', game })
    const setters = mockStateHooks()
    const tree = App()
    const header = findElement(tree, (element) => typeof element.props.onLanguageChange === 'function')
    header?.props.onLanguageChange('pl')

    expect(setters[0]).toHaveBeenCalledWith('pl')
    expect(setters[4]).not.toHaveBeenCalled()

    findElement(tree, (element) => element.type === 'button' && element.props.children === 'Resume game')?.props.onClick()
    expect(setters[4]).toHaveBeenCalledWith(game)
    expect(game.events).toHaveLength(1)
    expect(game.players.map((player) => player.name)).toEqual(['Ann', 'Bob'])
  })

  it('renders save-status messages in the currently selected language', () => {
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'invalid' })
    let call = 0
    vi.mocked(React.useState).mockImplementation(((initial: unknown) => {
      call += 1
      const value = call === 1 ? 'pl' : typeof initial === 'function' ? (initial as () => unknown)() : initial
      return [value, vi.fn()]
    }) as never)

    const markup = renderToStaticMarkup(App())
    expect(markup).toContain('Zapisana gra jest uszkodzona.')
    expect(markup).not.toContain('The saved game is damaged.')
  })


  it('switches language during an active game without replacing gameplay state', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      events: [
        { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
      ],
    } as unknown as ReturnType<typeof createGame>
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'missing' })
    let index = 0
    const setters: ReturnType<typeof vi.fn>[] = []
    vi.mocked(React.useState).mockImplementation(((initial: unknown) => {
      const current = index++
      const value = current === 4 ? game : typeof initial === 'function' ? (initial as () => unknown)() : initial
      const setter = vi.fn()
      setters.push(setter)
      return [value, setter]
    }) as never)

    const tree = App()
    const header = findElement(tree, (element) => typeof element.props.onLanguageChange === 'function')
    header?.props.onLanguageChange('es')

    expect(setters[0]).toHaveBeenCalledWith('es')
    expect(setters[4]).not.toHaveBeenCalled()
    expect(game.events).toEqual([
      { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
    ])
    expect(game.players.map((player) => player.name)).toEqual(['Ann', 'Bob'])
  })

})
