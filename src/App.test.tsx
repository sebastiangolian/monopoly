import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as persistence from './game/persistence'
import { createGame } from './game/rules'

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, useState: vi.fn(actual.useState), useEffect: vi.fn() }
})

vi.mock('./components/Setup', async () => {
  const React = await import('react')
  return {
    default: (props: { onStart: (names: string[]) => void }) =>
      React.createElement('button', { type: 'button', onClick: () => props.onStart(['Ann', 'Bob']) }, 'Start game'),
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
  afterEach(() => vi.restoreAllMocks())
  it('offers resume and new game, and restores the complete saved state', () => {
    const game = createGame(['Ann', 'Bob'])
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'loaded', game })
    const setters = mockStateHooks()
    const tree = App()
    const markup = renderToStaticMarkup(tree)

    expect(markup).toContain('Saved game found')
    expect(markup).toContain('Resume game')
    expect(markup).toContain('New game')
    findElement(tree, (element) => element.type === 'button' && element.props.children === 'Resume game')?.props.onClick()
    expect(setters[1]).toHaveBeenCalledWith(game)
    expect(setters[2]).toHaveBeenCalledWith(null)
  })

  it('clears the previous save when New game is selected', () => {
    const game = createGame(['Ann', 'Bob'])
    const remove = vi.spyOn(persistence, 'removeGameSave').mockReturnValue(true)
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'loaded', game })
    const setters = mockStateHooks()
    const tree = App()
    findElement(tree, (element) => element.type === 'button' && element.props.children === 'New game')?.props.onClick()
    expect(remove).toHaveBeenCalledOnce()
    expect(setters[2]).toHaveBeenCalledWith(null)

  })

  it('starts a new game from the setup screen when no save exists', () => {
    vi.spyOn(persistence, 'readGameSave').mockReturnValue({ status: 'missing' })
    const setters = mockStateHooks()
    const tree = App()
    findElement(tree, (element) => element.type === 'button' && element.props.children === 'Start game')?.props.onClick()
    expect(setters[1]).toHaveBeenCalledWith(expect.objectContaining({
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
