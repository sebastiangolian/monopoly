import { describe, expect, it } from 'vitest'
import { appBase, pwaOptions } from './vite.config'

describe('PWA configuration', () => {
  it('uses the GitHub Pages application base consistently', () => {
    expect(appBase).toBe('/monopoly/')
    expect(pwaOptions.manifest.start_url).toBe(appBase)
    expect(pwaOptions.manifest.scope).toBe(appBase)
    expect(pwaOptions.workbox.navigateFallback).toBe('/monopoly/index.html')
  })

  it('prompts before applying a service-worker update', () => {
    expect(pwaOptions.registerType).toBe('prompt')
  })

  it('precaches the application shell and local image and manifest assets', () => {
    expect(pwaOptions.workbox.globPatterns).toContain('**/*.{js,css,html,ico,png,svg,webmanifest}')
    expect(pwaOptions.includeAssets).toEqual(expect.arrayContaining([
      'icon.svg', 'icon-maskable.svg', 'icon-192.png', 'icon-512.png',
    ]))
  })

  it('declares installable app identity, colours and icon purposes', () => {
    const { manifest } = pwaOptions
    expect(manifest.name).toBe('Monopoly')
    expect(manifest.short_name).toBe('Monopoly')
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toBe('#0b6e4f')
    expect(manifest.background_color).toBe('#0b6e4f')
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }),
      expect.objectContaining({ src: 'icon-maskable.svg', purpose: 'maskable' }),
    ]))
  })

  it('cleans outdated caches and lets the active worker control open clients', () => {
    expect(pwaOptions.workbox.cleanupOutdatedCaches).toBe(true)
    expect(pwaOptions.workbox.clientsClaim).toBe(true)
  })
})
