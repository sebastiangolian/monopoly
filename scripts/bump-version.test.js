import { describe, expect, it } from 'vitest'
import { getBumpType, incrementVersion } from './bump-version.js'

describe('getBumpType', () => {
  it.each([
    ['feat!: redesign save format', '', 'major'],
    ['feat(api)!: remove legacy endpoint', '', 'major'],
    ['fix: handle missing save metadata', 'BREAKING CHANGE: old saves are no longer supported', 'major'],
    ['feat: add player statistics', '', 'minor'],
    ['feat(ui): add game settings', '', 'minor'],
    ['fix: correct rent calculation', '', 'patch'],
    ['docs: explain game rules', '', 'patch'],
    ['chore: update dependencies', '', 'patch'],
    ['test: cover version bumping', '', 'patch'],
    ['refactor: simplify game state', '', 'patch'],
  ])('classifies %s as %s', (title, body, expected) => {
    expect(getBumpType(title, body)).toBe(expected)
  })
})

describe('incrementVersion', () => {
  it.each([
    ['1.2.3', 'major', '2.0.0'],
    ['1.2.3', 'minor', '1.3.0'],
    ['1.2.3', 'patch', '1.2.4'],
    ['0.0.9', 'patch', '0.0.10'],
  ])('increments %s by %s to %s', (version, bumpType, expected) => {
    expect(incrementVersion(version, bumpType)).toBe(expected)
  })

  it('rejects invalid semantic versions', () => {
    expect(() => incrementVersion('v1.2.3', 'patch')).toThrow('Invalid package version')
  })

  it('rejects unknown bump types', () => {
    expect(() => incrementVersion('1.2.3', 'none')).toThrow('Unknown bump type')
  })
})
