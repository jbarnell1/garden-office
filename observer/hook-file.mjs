import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { lstat, open, realpath, mkdir, rename, unlink, link, copyFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, dirname, resolve, isAbsolute } from 'node:path'
import { hookFiles } from '../public/host-files.js'

export const maxSize = 256 * 1024
// Windows takes either slash. A folder set as C:/office is still C:\office.
const fold = (path) => (process.platform === 'win32' ? path.replaceAll('/', '\\').toLowerCase() : path)
export const same = (a, b) => fold(a) === fold(b)
const trusted = (info) =>
  process.platform === 'win32' || (info.uid === process.getuid() && !(info.mode & 0o022))
const safeFile = (info) => info.isFile() && info.nlink === 1 && info.size <= maxSize

export function localPath(path) {
  if (!isAbsolute(path) || /^[\\/]{2}|[\0-\x1f]/.test(path) || dirname(resolve(path)) === resolve(path))
    throw Error('Choose a local absolute folder.')
  return resolve(path)
}

export function settingsLocation(root, host, user) {
  const [first, ...rest] = hookFiles[host].split('/')
  const home =
    host === 'claude' ? process.env.CLAUDE_CONFIG_DIR : host === 'codex' ? process.env.CODEX_HOME : undefined
  if (user) {
    if (!['claude', 'codex'].includes(host)) throw RangeError()
    const dir = localPath(home || join(homedir(), first))
    return { dir, path: join(dir, host === 'claude' ? 'settings.json' : 'hooks.json') }
  }
  const dir = join(root, first)
  if (same(root, resolve(homedir())) || (home && same(resolve(home), dir))) return
  return { dir, path: join(dir, ...rest) }
}

// Check physical directories before reading or writing. The final directory
// must already have a real parent. Never create through a symlink or junction.
export async function checkedDirectory(dir, create = false, privateOwner = false) {
  localPath(dir)
  if (create) {
    const parent = dirname(dir)
    if (!same(await realpath(parent), parent)) throw RangeError()
    await mkdir(dir, { mode: 0o700 }).catch((error) => {
      if (error.code !== 'EEXIST') throw error
    })
  }
  const info = await lstat(dir)
  if (!info.isDirectory() || (privateOwner && !trusted(info)) || !same(await realpath(dir), dir))
    throw RangeError()
}

export async function boundedFile(path, privateOwner = false) {
  const before = await lstat(path)
  if (!safeFile(before) || (privateOwner && !trusted(before)) || !same(await realpath(path), path))
    throw RangeError()
  const file = await open(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  )
  try {
    const actual = await file.stat()
    if (
      !safeFile(actual) ||
      actual.ino !== before.ino ||
      actual.dev !== before.dev ||
      (privateOwner && !trusted(actual))
    )
      throw RangeError()
    const buffer = Buffer.alloc(actual.size + 1)
    const { bytesRead } = await file.read(buffer)
    if (bytesRead !== actual.size) throw RangeError()
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

export async function readSettings(location, forEdit = false) {
  if (!location) return { state: 'skipped' }
  const { dir, path } = location
  try {
    await checkedDirectory(dir, false, forEdit)
    if (dirname(path) !== dir) await checkedDirectory(dirname(path))
    const data = await boundedFile(path, forEdit)
    try {
      const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
      return { source, value: JSON.parse(source) }
    } catch {
      return { state: 'invalid' }
    }
  } catch (error) {
    return {
      state: error.code === 'ENOENT' ? 'absent' : error instanceof RangeError ? 'skipped' : 'unreadable',
    }
  }
}

// Offices share these folders. Another one saving its own file holds the lock
// for a few milliseconds, or longer on a busy computer, so wait for it. A lock left by a crash still fails.
async function takeLock(path, patience = 6000) {
  const stop = Date.now() + patience
  for (;;) {
    try {
      return await open(path, 'wx', 0o600)
    } catch (error) {
      // Windows can report a lock that is just being removed as EPERM.
      const held = error.code === 'EEXIST' || (process.platform === 'win32' && error.code === 'EPERM')
      if (!held || Date.now() >= stop) throw error
    }
    await new Promise((done) => setTimeout(done, 15 + Math.random() * 25))
  }
}

// Windows refuses to replace a file while anyone has it open, even to read.
// That lasts a moment, or longer on a busy computer, so try again. Look before each try, because the host
// can save its own change in between.
async function swap(tmp, path, unchanged, patience = 6000) {
  const stop = Date.now() + patience
  for (;;) {
    await unchanged()
    try {
      return await rename(tmp, path)
    } catch (error) {
      const open = process.platform === 'win32' && ['EPERM', 'EACCES', 'EBUSY'].includes(error.code)
      if (!open || Date.now() >= stop) throw error
    }
    await new Promise((done) => setTimeout(done, 5 + Math.random() * 20))
  }
}

// Serialize only our own edits. A last exact re-read catches changes by a host
// during review. Never truncate a live file or retain a backup of host secrets.
export async function replaceSettings(location, before, source) {
  const { dir, path } = location
  if (dirname(path) !== dir || Buffer.byteLength(source) > maxSize) throw RangeError()
  await checkedDirectory(dir, true, true)
  const lock = join(dir, '.garden-office.lock')
  const tmp = join(dir, '.garden-office-' + randomUUID() + '.tmp')
  const guard = await takeLock(lock)
  try {
    const temporary = await open(tmp, 'wx', 0o600)
    try {
      try {
        await temporary.writeFile(source)
        await temporary.sync()
      } finally {
        await temporary.close()
      }
      const unchanged = async () => {
        const latest = await readSettings(location, true)
        if (latest.state !== before.state || latest.source !== before.source)
          throw Error('Settings changed. Review a fresh diff.')
      }
      await unchanged()
      if (before.state === 'absent')
        await link(tmp, path).catch(async (error) => {
          // Some Windows volumes or sandboxes disallow hard links. Keep the
          // same no-clobber guarantee when publishing a brand-new settings file.
          if (!['EPERM', 'EOPNOTSUPP', 'ENOTSUP', 'ENOSYS'].includes(error.code)) throw error
          await copyFile(tmp, path, constants.COPYFILE_EXCL)
        })
      else await swap(tmp, path, unchanged)
    } finally {
      await unlink(tmp).catch(() => {})
    }
  } finally {
    await guard.close()
    await unlink(lock)
  }
}
