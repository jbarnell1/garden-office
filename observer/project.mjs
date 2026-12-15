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

// A copied snippet must never watch a different project. Permit subdirectories,
// resolving symlinks first. Only a fingerprint of the selected path is configured.
export async function inProject(project, cwd) {
  if (typeof cwd !== 'string' || !isAbsolute(cwd)) return false
  let dir = await realpath(cwd)
  while (true) {
    if (key(dir) === project) return true
    if (dirname(dir) === dir) return false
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
