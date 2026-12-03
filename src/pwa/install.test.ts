import { describe, expect, it } from 'vitest'
import { isStandaloneMode } from './install'

describe('PWA standalone detection', () => {
  it('recognizes the standard standalone display mode', () => {
    expect(isStandaloneMode(true)).toBe(true)
  })

  it('recognizes the iOS navigator standalone flag', () => {
    expect(isStandaloneMode(false, true)).toBe(true)
  })

  it('does not classify a regular browser tab as installed', () => {
    expect(isStandaloneMode(false, false)).toBe(false)
    expect(isStandaloneMode(false)).toBe(false)
  })
})
