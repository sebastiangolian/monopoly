import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '../game/rules'
import { readGameSave } from '../game/persistence'
import { applyPwaUpdate, isSafeToReload, scheduleSafeReload } from './update'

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


describe('safe automatic reload coordination', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('defers reload while a dialog is open and reloads when it closes', () => {
    let dialogOpen = true
    let observerCallback: MutationCallback = () => {}
    const listeners = new Map<string, EventListener>()
    const reload = vi.fn()
    vi.stubGlobal('document', {
      querySelector: () => dialogOpen ? {} : null,
      activeElement: {},
      documentElement: {},
      addEventListener: (type: string, listener: EventListener) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    })
    vi.stubGlobal('MutationObserver', class {
      constructor(callback: MutationCallback) { observerCallback = callback }
      observe() {}
      disconnect() {}
    })

    scheduleSafeReload(() => null, reload)
    expect(reload).not.toHaveBeenCalled()

    dialogOpen = false
    observerCallback([], {} as MutationObserver)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('defers reload while a text or number field is being edited', () => {
    class EditableElement {
      matches = vi.fn(() => true)
      hasAttribute = vi.fn(() => false)
    }
    const input = new EditableElement()
    const listeners = new Map<string, EventListener>()
    const reload = vi.fn()
    vi.stubGlobal('HTMLElement', EditableElement)
    vi.stubGlobal('document', {
      querySelector: () => null,
      activeElement: input,
      documentElement: {},
      addEventListener: (type: string, listener: EventListener) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    })
    vi.stubGlobal('MutationObserver', class {
      constructor(_callback: MutationCallback) {}
      observe() {}
      disconnect() {}
    })

    expect(isSafeToReload()).toBe(false)
    scheduleSafeReload(() => null, reload)
    expect(reload).not.toHaveBeenCalled()

    Object.defineProperty(document, 'activeElement', { value: {}, configurable: true })
    listeners.get('focusout')?.(new Event('focusout'))
    expect(reload).toHaveBeenCalledOnce()
  })


  it('saves the latest game before the deferred reload', () => {
    const storage = memoryStorage()
    vi.stubGlobal('window', { localStorage: storage })
    vi.stubGlobal('document', {
      querySelector: () => null,
      activeElement: {},
      documentElement: {},
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('MutationObserver', class {
      constructor(_callback: MutationCallback) {}
      observe() {}
      disconnect() {}
    })
    const game = createGame(['Alice', 'Bob'])
    const reload = vi.fn()

    scheduleSafeReload(() => game, reload)

    expect(readGameSave()).toEqual({ status: 'loaded', game })
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does not reload when the current game cannot be saved', () => {
    const storage = memoryStorage()
    storage.setItem.mockImplementation(() => { throw new Error('quota exceeded') })
    vi.stubGlobal('window', { localStorage: storage })
    vi.stubGlobal('document', {
      querySelector: () => null,
      activeElement: {},
      documentElement: {},
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('MutationObserver', class {
      constructor(_callback: MutationCallback) {}
      observe() {}
      disconnect() {}
    })
    const onSaveFailed = vi.fn()
    const reload = vi.fn()

    scheduleSafeReload(() => createGame(['Alice', 'Bob']), reload, onSaveFailed)

    expect(reload).not.toHaveBeenCalled()
    expect(onSaveFailed).toHaveBeenCalledOnce()
  })

  it('reloads immediately when no dialog or editable field is active', () => {
    vi.stubGlobal('document', {
      querySelector: () => null,
      activeElement: {},
      documentElement: {},
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('MutationObserver', class {
      constructor(_callback: MutationCallback) {}
      observe() {}
      disconnect() {}
    })
    const reload = vi.fn()

    scheduleSafeReload(() => null, reload)
    expect(reload).toHaveBeenCalledOnce()
  })
})
