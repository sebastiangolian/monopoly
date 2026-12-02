import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export function getBumpType(title, body = '') {
  const header = title.match(/^([a-z]+)(?:\([^)]+\))?(!)?: .+$/i)
  const breaking = /^BREAKING CHANGE:|^BREAKING-CHANGE:/im.test(body)

  if (breaking || header?.[2]) return 'major'
  if (header?.[1]?.toLowerCase() === 'feat') return 'minor'
  return 'patch'
}

export function incrementVersion(version, bumpType) {
  const match = version.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
  if (!match) throw new Error(\`Invalid package version: \${version}\`)

  let [, major, minor, patch] = match.map(Number)
  if (bumpType === 'major') {
    major += 1
    minor = 0
    patch = 0
  } else if (bumpType === 'minor') {
    minor += 1
    patch = 0
  } else if (bumpType === 'patch') {
    patch += 1
  } else {
    throw new Error(\`Unknown bump type: \${bumpType}\`)
  }

  return \`\${major}.\${minor}.\${patch}\`
}

export async function bumpVersion(title, body = '') {
  const bumpType = getBumpType(title, body)
  const packageJson = JSON.parse(await readFile('package.json', 'utf8'))
  const lockJson = JSON.parse(await readFile('package-lock.json', 'utf8'))
  const previousVersion = packageJson.version
  const version = incrementVersion(previousVersion, bumpType)

  packageJson.version = version
  lockJson.version = version
  if (lockJson.packages?.['']) lockJson.packages[''].version = version

  await writeFile('package.json', \`\${JSON.stringify(packageJson, null, 2)}\n\`)
  await writeFile('package-lock.json', \`\${JSON.stringify(lockJson, null, 2)}\n\`)

  return { previousVersion, version, bumpType }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [title = '', ...bodyParts] = process.argv.slice(2)
  const result = await bumpVersion(title, bodyParts.join(' '))
  console.log(\`Version bumped from \${result.previousVersion} to \${result.version} (\${result.bumpType})\`)
}
