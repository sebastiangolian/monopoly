import { describe, expect, it, vi } from 'vitest'
import { registerSW } from 'virtual:pwa-register'
import { registerPwaUpdate } from './register'

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn(() => vi.fn(async () => {})) }))

describe('PWA update registration', () => {
  it('registers immediately and exposes the update-available callback', () => {
    const onNeedRefresh = vi.fn()
    const updateSW = vi.fn(async () => {})
    vi.mocked(registerSW).mockReturnValue(updateSW)

    expect(registerPwaUpdate(onNeedRefresh)).toBe(updateSW)
    expect(registerSW).toHaveBeenCalledWith({ immediate: true, onNeedRefresh })
    const options = vi.mocked(registerSW).mock.calls.at(-1)?.[0]
    expect(options?.onNeedRefresh).toBeTypeOf('function')
    options?.onNeedRefresh?.()
    expect(onNeedRefresh).toHaveBeenCalledOnce()
  })
})
