import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bumpVersion, getBumpType, incrementVersion } from './bump-version.js'

describe('Conventional Commit version bump rules', () => {
  it.each([
    ['feat: add a feature', 'minor'],
    ['feat(ui): add a feature', 'minor'],
    ['feat!: redesign the API', 'major'],
    ['feat(ui)!: redesign the API', 'major'],
    ['fix: correct rent calculation', 'patch'],
    ['docs: update the README', 'patch'],
    ['chore: update dependencies', 'patch'],
    ['refactor(game): simplify state', 'patch'],
    ['perf: optimize rendering', 'patch'],
    ['test: cover version rules', 'patch'],
  ])('classifies "%s" as %s', (title, expected) => {
    expect(getBumpType(title)).toBe(expected)
  })

  it('treats a BREAKING CHANGE footer as major for any commit type', () => {
    expect(getBumpType('fix: change persisted format\n\nBREAKING CHANGE: old saves are incompatible')).toBe('major')
    expect(getBumpType('docs: describe migration\n\nBREAKING CHANGE: config key renamed')).toBe('major')
    expect(getBumpType('fix: change persisted format\r\n\r\nBREAKING CHANGE: old saves are incompatible')).toBe('major')
  })

  it.each(['add feature', 'feat:', 'feat add feature', 'Feat add: feature'])(
    'rejects invalid Conventional Commit title "%s"',
    (title) => expect(() => getBumpType(title)).toThrow('Invalid Conventional Commit title'),
  )

  it('rejects a missing title', () => {
    expect(() => getBumpType(undefined)).toThrow('non-empty')
  })
})

describe('semantic version increment', () => {
  it.each([
    ['1.2.3', 'major', '2.0.0'],
    ['1.2.3', 'minor', '1.3.0'],
    ['1.2.3', 'patch', '1.2.4'],
    ['0.0.0', 'major', '1.0.0'],
    ['0.9.9', 'minor', '0.10.0'],
    ['1.2.9', 'patch', '1.2.10'],
  ])('increments %s by %s to %s', (version, type, expected) => {
    expect(incrementVersion(version, type)).toBe(expected)
  })

  it.each(['', 'v1.2.3', '1.2', '1.2.3-beta.1', '01.2.3', '1.x.3'])(
    'rejects invalid version "%s"',
    (version) => expect(() => incrementVersion(version, 'patch')).toThrow('Invalid package version'),
  )

  it('rejects an unknown bump type', () => {
    expect(() => incrementVersion('1.2.3', 'none')).toThrow('Unknown version bump type')
  })
})

describe('package metadata update', () => {
  let rootDir

  afterEach(async () => {
    if (rootDir) await rm(rootDir, { recursive: true, force: true })
    rootDir = undefined
  })

  async function createProject(version = '1.2.3', lockVersion = version) {
    rootDir = await mkdtemp(path.join(os.tmpdir(), 'monopoly-version-'))
    await writeFile(path.join(rootDir, 'package.json'), JSON.stringify({ name: 'monopoly', version, private: true }))
    await writeFile(path.join(rootDir, 'package-lock.json'), JSON.stringify({
      name: 'monopoly',
      version: lockVersion,
      lockfileVersion: 3,
      packages: { '': { name: 'monopoly', version: lockVersion } },
    }))
  }

  it('updates package.json and both package-lock version fields from package.json', async () => {
    await createProject()
    await expect(bumpVersion({ title: 'feat: add version display', rootDir })).resolves.toBe('1.3.0')

    const packageJson = JSON.parse(await readFile(path.join(rootDir, 'package.json'), 'utf8'))
    const packageLock = JSON.parse(await readFile(path.join(rootDir, 'package-lock.json'), 'utf8'))
    expect(packageJson.version).toBe('1.3.0')
    expect(packageLock.version).toBe('1.3.0')
    expect(packageLock.packages[''].version).toBe('1.3.0')
    expect(packageJson.private).toBe(true)
  })

  it('does not write files when lockfile metadata is inconsistent', async () => {
    await createProject('1.2.3', '1.2.2')
    await expect(bumpVersion({ title: 'fix: patch', rootDir })).rejects.toThrow('does not match')
    const packageJson = JSON.parse(await readFile(path.join(rootDir, 'package.json'), 'utf8'))
    expect(packageJson.version).toBe('1.2.3')
  })

  it('does not write files for an invalid pull request title', async () => {
    await createProject()
    await expect(bumpVersion({ title: 'not conventional', rootDir })).rejects.toThrow('Invalid Conventional Commit title')
    const packageJson = JSON.parse(await readFile(path.join(rootDir, 'package.json'), 'utf8'))
    expect(packageJson.version).toBe('1.2.3')
  })
})
