import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Workbox } from 'workbox-window'
import { PWA_UPDATE_CHECK_INTERVAL_MS, registerPwaUpdate } from './register'

const mocks = vi.hoisted(() => ({
  instances: [] as Array<{
    url: string
    options: unknown
    listeners: Map<string, (event: { isUpdate?: boolean; isExternal?: boolean }) => void>
    register: ReturnType<typeof vi.fn>
  }>,
  registration: undefined as unknown as ServiceWorkerRegistration,
}))

vi.mock('workbox-window', () => ({
  Workbox: vi.fn(function (url: string, options: unknown) {
      const instance = {
        url,
        options,
        listeners: new Map<string, (event: { isUpdate?: boolean; isExternal?: boolean }) => void>(),
        register: vi.fn(async () => mocks.registration),
        addEventListener: vi.fn((type: string, listener: (event: { isUpdate?: boolean; isExternal?: boolean }) => void) => {
          instance.listeners.set(type, listener)
        }),
      }
      mocks.instances.push(instance)
      return instance
  }),
}))

describe('PWA update registration', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.instances.length = 0
    mocks.registration = {
      installing: null,
      update: vi.fn(async () => {}),
    } as unknown as ServiceWorkerRegistration
    vi.stubGlobal('navigator', { onLine: true, serviceWorker: {} })
    // Vitest runs in Node: provide the minimal document/window the registration listens to.
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
    // Resolve setInterval at call time so it uses the fake timers installed above.
    vi.stubGlobal('window', { setInterval: (...args: Parameters<typeof setInterval>) => setInterval(...args) })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('registers without HTTP cache and checks for updates on startup', async () => {
    registerPwaUpdate(vi.fn())
    await Promise.resolve()

    expect(Workbox).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
      type: 'classic',
      updateViaCache: 'none',
    })
    expect(mocks.instances[0].register).toHaveBeenCalledWith({ immediate: true })
    expect(mocks.registration.update).toHaveBeenCalledOnce()
  })

  it('checks for updates when the document becomes visible and every 30 minutes', async () => {
    registerPwaUpdate(vi.fn())
    await Promise.resolve()

    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(mocks.registration.update).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(PWA_UPDATE_CHECK_INTERVAL_MS)
    expect(mocks.registration.update).toHaveBeenCalledTimes(3)
  })

  it('notifies the app when an updated worker activates', async () => {
    const onNeedRefresh = vi.fn()
    registerPwaUpdate(onNeedRefresh)
    mocks.instances[0].listeners.get('activated')?.({ isUpdate: true })
    expect(onNeedRefresh).toHaveBeenCalledOnce()
  })

  it('skips update checks while offline or while a worker is installing', async () => {
    vi.stubGlobal('navigator', { onLine: false, serviceWorker: {} })
    registerPwaUpdate(vi.fn())
    await Promise.resolve()
    expect(mocks.registration.update).not.toHaveBeenCalled()

    vi.stubGlobal('navigator', { onLine: true, serviceWorker: {} })
    ;(mocks.registration as unknown as { installing: ServiceWorker | null }).installing = {} as ServiceWorker
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(mocks.registration.update).not.toHaveBeenCalled()
  })

  it('does not interrupt the app when an update check fails', async () => {
    mocks.registration.update = vi.fn(async () => { throw new Error('offline') })
    registerPwaUpdate(vi.fn())
    await Promise.resolve()

    expect(mocks.registration.update).toHaveBeenCalledOnce()
  })
})
