import { describe, expect, it } from 'vitest'
import { pwaOptions } from './vite.config'

describe('PWA automatic update configuration', () => {
  it('activates new service workers and claims existing clients automatically', () => {
    expect(pwaOptions.registerType).toBe('autoUpdate')
    expect(pwaOptions.workbox.skipWaiting).toBe(true)
    expect(pwaOptions.workbox.clientsClaim).toBe(true)
  })

  it('cleans outdated Workbox precaches when the new worker activates', () => {
    expect(pwaOptions.workbox.cleanupOutdatedCaches).toBe(true)
  })
})
