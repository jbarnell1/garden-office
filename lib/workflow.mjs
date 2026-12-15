import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { isOpaque } from '../observer/events.mjs'

const day = 86400000
const signals = ['handoff', 'plan', 'teams', 'github', 'test', 'waiting', 'read', 'write']
const fields = ['peak', ...signals]
const dayOf = (date) => {
  const d = new Date(date)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / day
}

// The event feed overlaps on every poll. Daily maxima and presence flags are
// idempotent even when a worker finishes between polls or a log is pruned.
// Never carry event IDs, session IDs, model names or exact times into storage.
function collect(days, events, now) {
  const active = new Map()
  for (const { agent, session, type, at } of [...events].sort((a, b) => a.at - b.at)) {
    if (!Number.isSafeInteger(at) || at > now || at < now - day / 2) continue
    const id = agent || session
    if (!id) continue
    const entry = (days[dayOf(at)] ??= { peak: 0 })
    if (agent && (type === 'start' || type === 'end')) entry.handoff = 1
    if (signals.includes(type)) entry[type] = 1
    for (const [key, last] of active) if (at - last > 90000) active.delete(key)
    if (['idle', 'end', 'error'].includes(type)) active.delete(id)
    else active.set(id, at)
    entry.peak = Math.min(50, Math.max(entry.peak, active.size))
  }
}

function summarize(days, enabled) {
  const rows = Object.values(days)
  const peaks = rows.map((row) => row.peak).sort((a, b) => b - a)
  return {
    enabled,
    days: rows.length,
    peak: peaks[0] ?? 0,
    repeated: peaks[1] ?? 0,
    signals: Object.fromEntries(signals.map((key) => [key, rows.filter((row) => row[key]).length])),
  }
}

async function info(path) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

export function workflowMemory(project, clock = Date.now) {
  if (!isOpaque(project)) throw Error('Invalid project id')
  const home = resolve(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'))
  const folder = join(home, 'workflows')
  const path = join(folder, project + '.json')
  let queue = Promise.resolve()
  const enqueue = (fn) => (queue = queue.catch(() => {}).then(fn))

  async function checkedFile(create = false) {
    for (const dir of [home, folder]) {
      if (create) await mkdir(dir, { recursive: true, mode: 0o700 })
      const stat = await info(dir)
      if (!stat) return
      if (!stat.isDirectory()) throw Error('Unsafe workflow folder')
    }
    const stat = await info(path)
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw Error('Unsafe workflow file')
    return stat
  }

  async function save(data) {
    const temp = path + '.' + randomUUID()
    await writeFile(temp, data, { mode: 0o600, flag: 'wx' })
    try {
      await rename(temp, path)
    } catch (error) {
      await unlink(temp).catch(() => {})
      throw error
    }
  }

  // File presence is the per-project opt-in. Expire on the next read, even
  // when the office has no active agents. Validate a fixed schema on disk.
  async function update(events, report) {
    const stat = await checkedFile()
    if (!stat && !report) return
    const now = clock()
    const today = dayOf(now)
    const days = {}
    let raw
    if (stat) {
      if (stat.size > 8192) throw Error('Invalid workflow file')
      raw = await readFile(path, 'utf8')
      const data = JSON.parse(raw)
      for (let i = today - 13; i <= today; i++) {
        const row = data?.[i]
        if (!Number.isInteger(row?.peak) || row.peak < 0 || row.peak > 50) continue
        days[i] = Object.fromEntries(
          fields.filter((k) => k === 'peak' || row[k] === 1).map((k) => [k, row[k]]),
        )
      }
    }
    collect(days, events, now)
    const next = JSON.stringify(days)
    if (stat && next !== raw) await save(next)
    if (report) return summarize(days, !!stat)
  }

  const clear = () =>
    enqueue(async () => {
      if (await checkedFile()) await unlink(path)
      return { enabled: false }
    })
  return {
    clear,
    setEnabled(enabled) {
      if (!enabled) return clear()
      return enqueue(async () => {
        if (!(await checkedFile(true))) await save('{}')
        return { enabled: true }
      })
    },
    observe: (events) => enqueue(() => update(events, false)),
    report: (events) => enqueue(() => update(events, true)),
  }
}
