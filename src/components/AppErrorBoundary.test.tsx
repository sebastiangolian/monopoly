import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppErrorBoundary from './AppErrorBoundary'
import { readGameSave, removeGameSave } from '../game/persistence'
import { appError } from '../i18n/appError'
import { getInitialLanguage } from '../i18n/preferences'

vi.mock('../game/persistence', () => ({
  readGameSave: vi.fn(),
  removeGameSave: vi.fn(),
}))

vi.mock('../i18n/preferences', () => ({ getInitialLanguage: vi.fn(() => 'en') }))

function createBoundary() {
  const boundary = new AppErrorBoundary({ children: <p>Game screen</p> })
  const setState = vi.fn()
  Object.assign(boundary, { setState })
  return { boundary, setState }
}

describe('AppErrorBoundary', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders a recovery screen with restore and new-game actions after an error', () => {
    const { boundary } = createBoundary()
    boundary.state = { error: new Error('render failed'), recoveryMessage: '' }

    const html = renderToStaticMarkup(boundary.render() as ReactElement)
    expect(html).toContain('The game could not continue')
    expect(html).toContain('Your last saved game has been kept')
    expect(html).toContain('Restore last saved game')
    expect(html).toContain('Start a new game')
    expect(html).toContain('render failed')
  })

  it.each(['en', 'pl', 'es'] as const)('speaks the language of the game: %s', (language) => {
    vi.mocked(getInitialLanguage).mockReturnValue(language)
    const { boundary, setState } = createBoundary()
    boundary.state = { error: new Error('render failed'), recoveryMessage: '' }

    const html = renderToStaticMarkup(boundary.render() as ReactElement)
    const t = appError[language]
    for (const text of [t.title, t.kept, t.details, t.restore, t.startNew]) expect(html).toContain(text)
    expect(html).toContain(`lang="${language}"`)

    vi.mocked(readGameSave).mockReturnValue({ status: 'missing' })
    ;(boundary as unknown as { restoreSave: () => void }).restoreSave()
    expect(setState).toHaveBeenCalledWith({ recoveryMessage: t.noSave })
    vi.mocked(getInitialLanguage).mockReturnValue('en')
  })

  it('clears the boundary only when a valid saved game is available', () => {
    const { boundary, setState } = createBoundary()
    vi.mocked(readGameSave).mockReturnValue({ status: 'loaded', game: {} as never })

    ;(boundary as unknown as { restoreSave: () => void }).restoreSave()

    expect(readGameSave).toHaveBeenCalledOnce()
    expect(setState).toHaveBeenCalledWith({ error: null, recoveryMessage: '' })
  })

  it.each([
    ['missing', 'No valid saved game could be found. Start a new game instead.'],
    ['invalid', 'No valid saved game could be found. Start a new game instead.'],
    ['unavailable', 'Saved games are unavailable in this browser.'],
  ] as const)('keeps the recovery screen when the save is %s', (status, message) => {
    const { boundary, setState } = createBoundary()
    vi.mocked(readGameSave).mockReturnValue({ status })

    ;(boundary as unknown as { restoreSave: () => void }).restoreSave()

    expect(setState).toHaveBeenCalledWith({ recoveryMessage: message })
  })

  it('starts a new game only after the previous save was removed', () => {
    const { boundary, setState } = createBoundary()
    vi.mocked(removeGameSave).mockReturnValue(true)

    ;(boundary as unknown as { startNewGame: () => void }).startNewGame()

    expect(removeGameSave).toHaveBeenCalledOnce()
    expect(setState).toHaveBeenCalledWith({ error: null, recoveryMessage: '' })
  })

  it('does not clear the boundary if removing the save fails', () => {
    const { boundary, setState } = createBoundary()
    vi.mocked(removeGameSave).mockReturnValue(false)

    ;(boundary as unknown as { startNewGame: () => void }).startNewGame()

    expect(setState).toHaveBeenCalledWith({
      recoveryMessage: 'The previous save could not be removed. Check browser storage permissions and try again.',
    })
  })
})
