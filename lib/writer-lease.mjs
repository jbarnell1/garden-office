import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { randomUUID } from 'node:crypto'
import { mkdirSync, lstatSync, readdirSync, rmdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { digest } from '../observer/events.mjs'

function privateDirectory(path) {
  try {
    mkdirSync(path, { mode: 0o700 })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  checkDirectory(path)
}
function checkDirectory(path) {
  const info = lstatSync(path)
  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    (process.getuid && (info.uid !== process.getuid() || info.mode & 0o022))
  )
    throw Error()
}

// mkdir arbitrates between independent local services. A contender may only
// remove a *specific* dead process's nonce. Never steal by age or delete a
// replacement owner's directory recursively. Unknown ownership fails closed.
export function writerLease(
  provider,
  id,
  home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'),
) {
  if (!isAbsolute(home)) return
  const dir = join(home, 'writers')
  const lock = join(dir, digest('writer', provider, id))
  const marker = join(lock, process.pid + '-' + randomUUID())
  try {
    privateDirectory(home)
    privateDirectory(dir)
    try {
      mkdirSync(lock, { mode: 0o700 })
    } catch (e) {
      if (e.code !== 'EEXIST') return
      checkDirectory(lock)
      const entries = readdirSync(lock)
      if (entries.length !== 1) return
      const match = /^([1-9]\d{0,9})-[\da-f-]{36}$/.exec(entries[0])
      if (!match) return
      try {
        process.kill(Number(match[1]), 0)
        return
      } catch (error) {
        if (error.code !== 'ESRCH') return
      }
      unlinkSync(join(lock, entries[0]))
      rmdirSync(lock)
      mkdirSync(lock, { mode: 0o700 })
    }
    try {
      writeFileSync(marker, '', { flag: 'wx', mode: 0o600 })
    } catch {
      rmdirSync(lock)
      return
    }
    return () => {
      try {
        unlinkSync(marker)
        rmdirSync(lock)
      } catch {
        /* Never fall back to a wider removal. */
      }
    }
  } catch {
    return
  }
}
