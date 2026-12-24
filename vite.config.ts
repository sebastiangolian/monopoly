// @ts-ignore -- Vite config runs in Node; Node types are intentionally not part of the app project.
import { execFileSync } from 'node:child_process'
declare const process: { env: Record<string, string | undefined> }
import packageJson from './package.json'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from /monopoly/
export const appBase = '/monopoly/'

export const pwaOptions = {
  registerType: 'autoUpdate' as const,
  includeAssets: ['icon.svg', 'icon-maskable.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'],
  workbox: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
    // Only the browser's install dialog shows them; the game does not need them offline.
    globIgnores: ['screenshots/**'],
    navigateFallback: `${appBase}index.html`,
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
  },
  manifest: {
    id: appBase,
    name: 'Monopoly',
    short_name: 'Monopoly',
    description: 'Play the classic property trading board game with friends on one device.',
    theme_color: '#0b6e4f',
    background_color: '#0b6e4f',
    display: 'standalone' as const,
    orientation: 'any' as const,
    categories: ['games'],
    start_url: appBase,
    scope: appBase,
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: 'icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
    screenshots: [
      { src: 'screenshots/monopoly-narrow.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow' as const, label: 'The board with every street in view' },
      { src: 'screenshots/monopoly-narrow-buy.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow' as const, label: 'Buying a street' },
      { src: 'screenshots/monopoly-narrow-properties.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow' as const, label: 'Building houses' },
      { src: 'screenshots/monopoly-wide.png', sizes: '1280x900', type: 'image/png', form_factor: 'wide' as const, label: 'Monopoly game on a desktop screen' },
    ],
    shortcuts: [
      {
        name: 'New game',
        short_name: 'New game',
        description: 'Start a new Monopoly game.',
        url: `${appBase}?action=new-game`,
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      {
        name: 'Resume game',
        short_name: 'Resume',
        description: 'Continue your saved Monopoly game.',
        url: `${appBase}?action=resume-game`,
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
    ],
  },
}

const commitSha =
  process.env.GITHUB_SHA?.slice(0, 7) ||
  execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim()

export default defineConfig({
  base: appBase,
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __APP_COMMIT_SHA__: JSON.stringify(commitSha),
  },
  plugins: [react(), VitePWA(pwaOptions)],
})
