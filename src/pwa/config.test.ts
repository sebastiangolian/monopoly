import { describe, expect, it } from 'vitest'
import config, { appBase, pwaOptions } from '../../vite.config'

describe('PWA build configuration', () => {
  it('uses the GitHub Pages base path for the app, manifest scope and offline fallback', () => {
    expect(appBase).toBe('/monopoly/')
    expect(pwaOptions.workbox.navigateFallback).toBe('/monopoly/index.html')
    expect(pwaOptions.manifest.start_url).toBe('/monopoly/')
    expect(pwaOptions.manifest.scope).toBe('/monopoly/')
  })

  it('defines the app identity, standalone display and matching theme colors', () => {
    expect(pwaOptions.manifest).toMatchObject({
      name: 'Monopoly',
      short_name: 'Monopoly',
      display: 'standalone',
      theme_color: '#0b6e4f',
      background_color: '#0b6e4f',
    })
  })

  it('includes standard and maskable icon assets in the generated manifest', () => {
    expect(pwaOptions.includeAssets).toEqual(expect.arrayContaining([
      'icon.svg',
      'icon-maskable.svg',
      'icon-192.png',
      'icon-512.png',
    ]))
    expect(pwaOptions.manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: 'icon-192.png', sizes: '192x192' }),
      expect.objectContaining({ src: 'icon-512.png', sizes: '512x512' }),
      expect.objectContaining({ src: 'icon-maskable.svg', purpose: 'maskable' }),
    ]))
  })

  it('activates service-worker updates automatically and precaches production assets', () => {
    expect(pwaOptions.registerType).toBe('autoUpdate')
    expect(pwaOptions.workbox.globPatterns).toContain('**/*.{js,css,html,ico,png,svg,webmanifest}')
    expect(pwaOptions.workbox.skipWaiting).toBe(true)
    expect(pwaOptions.workbox.cleanupOutdatedCaches).toBe(true)
    expect(pwaOptions.workbox.clientsClaim).toBe(true)
  })
  it('injects the package version and short build commit SHA', () => {
    expect(JSON.parse(String(config.define?.__APP_VERSION__))).toMatch(/^\\d+\\.\\d+\\.\\d+$/)
    expect(JSON.parse(String(config.define?.__APP_COMMIT_SHA__))).toMatch(/^(?:[a-f0-9]{7}|local)$/)
  })
})
