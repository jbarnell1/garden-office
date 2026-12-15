import { join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { isOpaque } from '../observer/events.mjs'

// A clock cutoff can hide a delayed hook or a second event in the same millisecond.
// Only acknowledge IDs actually presented to the reader, intersected with live history.
export function checkIn(project) {
  if (!isOpaque(project)) throw new RangeError('Invalid project')
  const home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  const dir = join(home, 'reviews')
  const path = join(dir, project + '.json')
  let queue = Promise.resolve()
  const enqueue = (fn) => (queue = queue.catch(() => {}).then(fn))
  async function ready(create = false) {
    for (const folder of [home, dir]) {
      if (create) await mkdir(folder, { recursive: true, mode: 0o700 })
      const stat = await lstat(folder).catch((err) => {
        if (err.code !== 'ENOENT') throw err
      })
      if (!stat) return false
      if (!stat.isDirectory()) throw new Error('Unsafe review folder')
    }
    return true
  }
  async function load() {
    try {
      if (!(await ready())) return { at: 0, ids: [] }
      const info = await lstat(path)
      if (!info.isFile() || info.nlink !== 1 || info.size > 21000) throw new Error('Invalid review file')
      const value = JSON.parse(await readFile(path, 'utf8'))
      if (
        Number.isSafeInteger(value?.at) &&
        value.at <= Date.now() &&
        value.at > Date.now() - 43200000 &&
        Array.isArray(value.ids)
      )
        return { at: value.at, ids: value.ids.filter(isOpaque).slice(-720) }
    } catch (err) {
      if (err.code !== 'ENOENT' && !(err instanceof SyntaxError)) throw err
    }
    return { at: 0, ids: [] }
  }
  return {
    load,
    mark(ids, current) {
      if (!Array.isArray(ids) || ids.length > 720 || !ids.every(isOpaque))
        throw new RangeError('Invalid snapshot')
      return enqueue(async () => {
        const seen = new Set([...(await load()).ids, ...ids])
        const value = { at: Date.now(), ids: (await current()).filter((id) => seen.has(id)).slice(-720) }
        await ready(true)
        const tmp = path + '.' + randomUUID()
        await writeFile(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 })
        await rename(tmp, path)
        return value
      })
    },
    clear() {
      return enqueue(async () => {
        if (!(await ready())) return
        await unlink(path).catch((err) => {
          if (err.code !== 'ENOENT') throw err
        })
      })
    },
  }
}
