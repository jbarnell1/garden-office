import { constants, accessSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute } from 'node:path'

export function isNodePath(path) {
  return (
    typeof path === 'string' &&
    isAbsolute(path) &&
    !/^[\\/]{2}|[\0-\x1f]/.test(path) &&
    (process.platform === 'win32' ? /^[a-z]:\\(?:.*\\)?node\.exe$/i.test(path) : /\/node$/.test(path))
  )
}

// Do not search PATH, run a shim, or silently switch Node installations.
// Homebrew resolves /opt/homebrew/bin/node to a short-lived Cellar version.
// Only prefer an alias if it already points at this exact executable.
export function stableNode(path, resolve = realpathSync) {
  const brew = /^(.*)\/Cellar\/(node(?:@\d+)?)\/[^/]+\/bin\/node$/.exec(path)
  if (brew) {
    for (const alias of [brew[1] + '/opt/' + brew[2] + '/bin/node', brew[1] + '/bin/node']) {
      try {
        if (resolve(alias) === resolve(path)) return alias
      } catch {
        // Optional alias absent or inaccessible.
      }
    }
  }
  return path
}

export function executable(path) {
  if (!isNodePath(path)) return false
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

export function nodePath() {
  const path = process.versions.electron ? process.env.npm_node_execpath : process.execPath
  if (!executable(path))
    throw new Error('Generate the hook preview with Node from the command line. See docs/CONNECT.md.')
  return stableNode(path)
}
