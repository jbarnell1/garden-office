import { mkdir, lstat, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve, isAbsolute } from 'node:path'
import { digest, isOpaque } from './events.mjs'

function key(path) {
  return digest(process.platform === 'win32' ? path.toLowerCase() : path)
}

export async function projectKey(path) {
  const root = await realpath(resolve(path))
  if (!(await lstat(root)).isDirectory()) throw new Error('Choose an existing project directory.')
  return key(root)
}

// Permit ordinary subdirectories, resolving symlinks first. A nested checkout
// or linked worktree must use its own observer, even beneath a watched root.
export async function inProject(project, cwd) {
  return isOpaque(project) && (await allowedProject([project], cwd)) === project
}

export const maxFolders = 64
const prefix = 'allow-'
export const allowScope = (keys) => prefix + [...keys].sort().join('-')
export function scopeKeys(scope) {
  if (
    typeof scope !== 'string' ||
    !scope.startsWith(prefix) ||
    scope.length > prefix.length + 25 * maxFolders - 1
  )
    return
  const keys = scope.slice(prefix.length).split('-')
  if (keys.every((key, i) => isOpaque(key) && (!i || key > keys[i - 1]))) return keys
}

export async function allowedProject(keys, cwd) {
  if (typeof cwd !== 'string' || !isAbsolute(cwd) || /^[\\/]{2}/.test(cwd)) return
  let dir = await realpath(cwd)
  if (!(await lstat(dir)).isDirectory()) return
  while (true) {
    const id = key(dir)
    if (keys.includes(id)) return id
    try {
      await lstat(join(dir, '.git'))
      return
    } catch (error) {
      if (error.code !== 'ENOENT') return
    }
    if (dirname(dir) === dir) return
    dir = dirname(dir)
  }
}

export async function observerDirectory(project, kind, create = false) {
  if (!['events', 'usage'].includes(kind) || !isOpaque(project)) throw new Error('Invalid project id')
  let dir = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  if (!isAbsolute(dir)) throw new Error('Choose an absolute Garden Office home.')
  for (const part of ['', kind, project]) {
    dir = join(dir, part)
    if (create) await mkdir(dir, { mode: 0o700, recursive: true })
    const info = await lstat(dir).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!info) return
    if (!info.isDirectory()) throw new Error('Unsafe observer directory')
    if (
      kind === 'usage' &&
      process.platform !== 'win32' &&
      (info.uid !== process.getuid() || info.mode & (part ? 0o077 : 0o022))
    )
      throw new Error('Choose a private usage directory.')
  }
  return dir
}
