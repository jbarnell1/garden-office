import { constants } from 'node:fs'
import * as fs from 'node:fs/promises'
import { posix, win32 } from 'node:path'
import { validTools } from '../public/contracts-tools.js'

const windowsSuffixes = ['.exe', '.com', '.cmd', '.bat']
const mountRoots = /^\/(?:Network|Volumes|net|mnt|media|afs|proc|sys|dev|run\/user\/\d+\/gvfs)(?:\/|$)/i

// This is a metadata check, not executable discovery for a launch. Request
// data never supplies a directory, an environment variable or a suffix.
export async function toolVisibility(
  names,
  signal,
  {
    path = process.env.PATH ?? '',
    windows = process.platform === 'win32',
    drive = process.env.SystemDrive,
    extensions = process.env.PATHEXT,
    files = fs,
  } = {},
) {
  if (!validTools(names)) throw RangeError()
  const paths = windows ? win32 : posix
  const suffixes = windows
    ? windowsSuffixes.filter((ext) => !extensions || extensions.toLowerCase().split(';').includes(ext))
    : ['']
  function local(value) {
    if (!value || value.length > 2048 || /[\p{Cc}\p{Bidi_Control}]/u.test(value)) return false
    // Only use the Windows system volume. Ignore UNC, device, drive-relative
    // and other drive paths, which may include mapped network shares.
    if (windows)
      return (
        /^[a-z]:$/i.test(drive) &&
        /^[a-z]:[\\/]/i.test(value) &&
        value.slice(0, 2).toLowerCase() === drive.toLowerCase() &&
        !value.slice(2).includes(':')
      )
    return (
      value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !mountRoots.test(value)
    )
  }
  const dirs = new Set()
  for (const entry of path.split(paths.delimiter)) {
    if (!local(entry) || entry.split(/[\\/]/).includes('..')) continue
    dirs.add(paths.normalize(entry))
    if (dirs.size === 64) break
  }

  // Inspect ancestors before descending, so a symlink or junction in a PATH
  // entry cannot quietly redirect the whole search. Homebrew uses relative
  // symlinks. Resolve these one hop at a time and check each target again.
  const stats = new Map()
  async function visible(candidate, hops = 0) {
    if (!local(candidate) || hops > 12) return false
    let current = paths.parse(candidate).root
    const parts = candidate.slice(current.length).split(paths.sep)
    if (parts.length > 32) return false
    for (const [i, part] of parts.entries()) {
      if (signal?.aborted) return false
      current = paths.join(current, part)
      if (!stats.has(current)) stats.set(current, files.lstat(current))
      const info = await stats.get(current)
      if (info.isSymbolicLink()) {
        if (windows) return false
        const target = await files.readlink(current)
        if (target.startsWith('//') || target.includes('\\')) return false
        return visible(posix.resolve(posix.dirname(current), target, ...parts.slice(i + 1)), hops + 1)
      }
      if (i < parts.length - 1) {
        if (!info.isDirectory()) return false
      } else {
        if (!info.isFile()) return false
        if (!windows) await files.access(current, constants.X_OK)
        return true
      }
    }
    return false
  }
  return Promise.all(
    names.map(async (name) => {
      for (const dir of dirs) {
        for (const suffix of suffixes) {
          if (signal?.aborted) return false
          try {
            if (await visible(paths.join(dir, name + suffix))) return true
          } catch {
            // Missing or inaccessible candidates are indistinguishable to the
            // renderer. Filesystem errors can include private directory names.
          }
        }
      }
      return false
    }),
  )
}
