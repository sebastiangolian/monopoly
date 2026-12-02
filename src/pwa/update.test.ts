import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '../game/rules'
import { readGameSave, type GameState } from '../game/persistence'
import { applyPwaUpdate } from './update'

function memoryStorage() {
  let value: string | null = null
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, next: string) => { value = next }),
    removeItem: vi.fn(() => { value = null }),
  }
}

describe('safe PWA updates', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('saves the complete current game before asking the service worker to reload', async () => {
    const storage = memoryStorage()
    vi.stubGlobal('window', { localStorage: storage })
    const game = createGame(['Alice', 'Bob'])
    const updateSW = vi.fn(async () => {
      expect(readGameSave()).toEqual({ status: 'loaded', game })
    })

    await expect(applyPwaUpdate(game, updateSW)).resolves.toBe('updated')
    expect(storage.setItem).toHaveBeenCalledOnce()
    expect(updateSW).toHaveBeenCalledWith(true)
  })

  it('does not apply an update if the current game cannot be saved', async () => {
    const storage = memoryStorage()
    storage.setItem.mockImplementation(() => { throw new Error('quota exceeded') })
    vi.stubGlobal('window', { localStorage: storage })
    const updateSW = vi.fn(async () => {})

    await expect(applyPwaUpdate(createGame(['Alice', 'Bob']), updateSW)).resolves.toBe('save-failed')
    expect(updateSW).not.toHaveBeenCalled()
  })

  it('reports an update failure while retaining the saved game', async () => {
    const storage = memoryStorage()
    vi.stubGlobal('window', { localStorage: storage })
    const game = createGame(['Alice', 'Bob'])
    await expect(applyPwaUpdate(game, async () => { throw new Error('reload failed') })).resolves.toBe('update-failed')
    expect(readGameSave()).toEqual({ status: 'loaded', game })
  })

  it('allows an update when no game is active', async () => {
    const updateSW = vi.fn(async () => {})
    await expect(applyPwaUpdate(null, updateSW)).resolves.toBe('updated')
    expect(updateSW).toHaveBeenCalledWith(true)
  })
})
