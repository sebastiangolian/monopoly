#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const semverPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

export function getBumpType(pullRequestTitle) {
  if (typeof pullRequestTitle !== 'string' || !pullRequestTitle.trim()) {
    throw new Error('A non-empty Conventional Commit pull request title is required')
  }

  const title = pullRequestTitle.trim()
  const header = title.split(/\r?\n/, 1)[0]
  const match = header.match(/^([a-z]+)(?:\([^)]+\))?(!)?:\s+.+$/i)
  if (!match) {
    throw new Error('Invalid Conventional Commit title: "' + pullRequestTitle + '"')
  }

  if (match[2] || /(?:^|\r?\n)BREAKING CHANGE:\s*\S/i.test(title)) return 'major'
  return match[1].toLowerCase() === 'feat' ? 'minor' : 'patch'
}

export function incrementVersion(version, bumpType) {
  const match = typeof version === 'string' && version.match(semverPattern)
  if (!match) throw new Error('Invalid package version: "' + version + '"')

  const [major, minor, patch] = match.slice(1).map(Number)
  if (bumpType === 'major') return (major + 1) + '.0.0'
  if (bumpType === 'minor') return major + '.' + (minor + 1) + '.0'
  if (bumpType === 'patch') return major + '.' + minor + '.' + (patch + 1)
  throw new Error('Unknown version bump type: "' + bumpType + '"')
}

export async function bumpVersion({ title, rootDir = process.cwd() }) {
  const packagePath = path.join(rootDir, 'package.json')
  const lockPath = path.join(rootDir, 'package-lock.json')
  const packageJson = JSON.parse(await readFile(packagePath, 'utf8'))
  const packageLock = JSON.parse(await readFile(lockPath, 'utf8'))

  if (!packageJson.version) throw new Error('package.json must define a version')
  if (packageLock.version !== packageJson.version || packageLock.packages?.['']?.version !== packageJson.version) {
    throw new Error('package-lock.json version metadata does not match package.json')
  }

  const nextVersion = incrementVersion(packageJson.version, getBumpType(title))
  packageJson.version = nextVersion
  packageLock.version = nextVersion
  packageLock.packages[''].version = nextVersion

  await writeFile(packagePath, JSON.stringify(packageJson, null, 2) + '\n')
  await writeFile(lockPath, JSON.stringify(packageLock, null, 2) + '\n')
  return nextVersion
}

const invokedPath = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href
if (invokedPath === import.meta.url) {
  try {
    const title = process.argv.slice(2).join(' ')
    const version = await bumpVersion({ title })
    process.stdout.write('Version bumped to ' + version + '\n')
  } catch (error) {
    process.stderr.write(error.message + '\n')
    process.exitCode = 1
  }
}
