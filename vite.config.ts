import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
// @ts-ignore -- Vite config runs in Node; Node types are intentionally not part of the app project.\nimport { execFileSync } from 'node:child_process'\n\ndeclare const process: { env: Record<string, string | undefined> }\nimport packageJson from './package.json'

// GitHub Pages serves the app from /monopoly/
export const appBase = '/monopoly/'

export const pwaOptions = {
  registerType: 'autoUpdate' as const,
  includeAssets: ['icon.svg', 'icon-maskable.svg', 'icon-192.png', 'icon-512.png'],
  workbox: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
    navigateFallback: `${appBase}index.html`,
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
  },
  manifest: {
    name: 'Monopoly',
    short_name: 'Monopoly',
    description: 'Monopoly progressive web app',
    theme_color: '#0b6e4f',
    background_color: '#0b6e4f',
    display: 'standalone' as const,
    orientation: 'any' as const,
    start_url: appBase,
    scope: appBase,
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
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
