import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import config from './vite.config'

describe('Vite application version injection', () => {
  it('injects the package version as a JavaScript string literal', () => {
    const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
    expect(config.define?.__APP_VERSION__).toBe(JSON.stringify(version))
  })

  it('injects a short CI commit SHA or the local development fallback', () => {
    const commitSha = JSON.parse(String(config.define?.__APP_COMMIT_SHA__))
    expect(commitSha).toMatch(/^(?:[a-f0-9]{7}|local)$/)
  })
})
