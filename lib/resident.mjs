import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { checkedDirectory, readSettings, replaceSettings } from '../observer/hook-file.mjs'
import { releaseInfo, validReleaseConfig } from '../public/release-info.js'

const hour = 3600000
const token = () => randomBytes(12).toString('hex')
const time = (ms) => Number.isSafeInteger(ms) && ms >= 0 && ms <= 8640000000000000 - 2 * 24 * hour
const only = (value, keys) =>
  value &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).every((key) => keys.includes(key))
const localDay = (ms) => new Date(ms).setHours(0, 0, 0, 0)
// A crash after the durable debit must not immediately repeat the request.
// Give the bounded reader time to settle, then allow an explicit retry.
const leased = (w, at) => w.pending && at < w.lastAttempt + 5 * 60000

function validRequest(body) {
  if (body?.action === 'status') return only(body, ['action'])
  if (body?.action === 'start') return only(body, ['action', 'config']) && validReleaseConfig(body.config)
  if (!isOpaque(body?.id) || !isOpaque(body?.version)) return false
  const keys = ['action', 'id', 'version']
  if (body.action === 'revise') return only(body, [...keys, 'config']) && validReleaseConfig(body.config)
  if (body.action === 'seen')
    return (
      only(body, [...keys, 'tag']) &&
      typeof body.tag === 'string' &&
      body.tag.length > 0 &&
      body.tag.length <= 96
    )
  return ['run', 'pause', 'resume', 'retire'].includes(body.action) && only(body, keys)
}

function stored(state, project) {
  if (
    !only(state, ['project', 'day', 'used', 'watch']) ||
    state.project !== project ||
    !Number.isSafeInteger(state.day) ||
    state.day < -24 * hour ||
    state.day > 8640000000000000 - 24 * hour ||
    !Number.isInteger(state.used) ||
    state.used < 0 ||
    state.used > 12
  )
    return false
  const w = state.watch
  if (w === null) return true
  return (
    only(w, [
      'id',
      'version',
      'config',
      'paused',
      'due',
      'lastAttempt',
      'lastSuccess',
      'failed',
      'pending',
      'items',
    ]) &&
    isOpaque(w.id) &&
    isOpaque(w.version) &&
    validReleaseConfig(w.config) &&
    typeof w.paused === 'boolean' &&
    typeof w.failed === 'boolean' &&
    time(w.due) &&
    (w.lastAttempt === undefined || time(w.lastAttempt)) &&
    (w.lastSuccess === undefined || (time(w.lastSuccess) && time(w.lastAttempt))) &&
    (!w.failed || time(w.lastAttempt)) &&
    (w.pending === undefined || (isOpaque(w.pending) && time(w.lastAttempt) && !w.failed && !w.paused)) &&
    Array.isArray(w.items) &&
    w.items.length <= w.config.keep &&
    w.items.every(
      (item) =>
        only(item, ['tag', 'published', 'at', 'unread']) &&
        time(item.at) &&
        typeof item.unread === 'boolean' &&
        !!releaseInfo(w.config.source, item),
    ) &&
    new Set(w.items.map((item) => item.tag)).size === w.items.length
  )
}

function afterQuietHours(ms) {
  const date = new Date(ms)
  if (date.getHours() >= 22) return date.setHours(32, 0, 0, 0)
  if (date.getHours() < 8) return date.setHours(8, 0, 0, 0)
  return ms
}

// Schedule from the actual attempt. A sleeping machine owes one check on
// wake, never a burst of missed checks. Quiet hours use local wall time.
function schedule({ watch: w, used, day }, at) {
  if (w.paused) return { state: 'paused' }
  const limited = used >= w.config.budget
  let next = limited ? Math.max(w.due, new Date(day).setHours(24, 0, 0, 0)) : w.due
  if (w.config.quiet) {
    next = afterQuietHours(next)
    const wake = afterQuietHours(at)
    if (wake > at && wake > next) next = wake
  }
  if (leased(w, at)) return { state: 'checking', next }
  if (limited) return { state: 'limited', next }
  if (next < at) return { state: 'overdue', next }
  return { state: w.failed || w.pending ? 'offline' : 'waiting', next }
}

function response(status, data, at) {
  if (!data?.watch) return { status, watch: null }
  const { id, version, config, items, lastAttempt, lastSuccess } = data.watch
  const watch = { id, version, config, items, used: data.used, ...schedule(data, at) }
  // Budget and timing can override the state label without erasing the
  // outcome of a failed check or a process that died during its reservation.
  if (data.watch.failed || (data.watch.pending && !leased(data.watch, at))) watch.failed = true
  if (lastAttempt !== undefined) watch.lastAttempt = lastAttempt
  if (lastSuccess !== undefined) watch.lastSuccess = lastSuccess
  return { status, watch }
}

function complete(w, release, at) {
  delete w.pending
  w.failed = !release
  if (!release) return
  w.lastSuccess = at
  const { tag, published } = release
  // A lagging mirror must not re-announce an earlier, already evicted tag.
  if (w.items.some((item) => item.tag === tag) || published < w.items[0]?.published) return
  w.items.unshift({ tag, published, at, unread: true })
  w.items.length = Math.min(w.items.length, w.config.keep)
}

// A short transaction owns each durable change. A provider read never holds
// this queue. The file helper also checks an exact preimage under a private
// directory lock so two distinct processes cannot both reserve one attempt.
const queues = new Map()
const active = new Map()
export async function resident(project, { read, now = Date.now }) {
  if (!isOpaque(project) || typeof read !== 'function' || typeof now !== 'function') throw RangeError()
  const home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  const parent = join(home, 'residents')
  const dir = join(parent, project)
  const location = { dir, path: join(dir, 'watch.json') }
  const owner = Symbol()
  let closed = false

  async function load(at) {
    try {
      await checkedDirectory(home, false, true)
      await checkedDirectory(parent, false, true)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const before = await readSettings(location, true)
    const today = localDay(at)
    const data = before.state === 'absent' ? { project, day: today, used: 0, watch: null } : before.value
    if (!stored(data, project)) throw RangeError()
    if (today > data.day) {
      data.used = 0
      data.day = today
    }
    return { before, data }
  }

  function launch({ pending, config }) {
    const controller = new AbortController()
    active.set(dir, { owner, pending, controller })
    // If shutdown raced the durable debit, the queued close will retire the
    // reservation. Do not open a new connection after shutdown was requested.
    if (closed) return
    const fetchRelease = async () => {
      try {
        return releaseInfo(config.source, await read(config.source, controller.signal))
      } catch {
        return undefined
      }
    }
    fetchRelease().then((release) => {
      if (!closed && !controller.signal.aborted) return enqueue({ action: 'finish', pending, release })
    })
  }

  async function apply(body) {
    const { action } = body
    const at = now()
    if (!time(at) || (closed && action !== 'close')) return response('unavailable')
    const { before, data } = await load(at)
    const w = data.watch
    const result = (status = 'ok') => response(status, data, at)
    const running = active.get(dir)
    let launchNow = false
    if (action === 'status') return result()
    if (action === 'start') {
      if (w) return result('changed')
      data.watch = { id: token(), config: body.config, due: at, paused: false, failed: false, items: [] }
    } else if (action === 'close') {
      if (running?.owner !== owner || running.pending !== w?.pending) return result()
      complete(w, undefined, at)
    } else if (action === 'finish') {
      if (w?.pending !== body.pending || !leased(w, at)) return result('changed')
      complete(w, body.release, at)
    } else {
      if (action === 'tick') {
        if (!w || w.paused || leased(w, at) || schedule(data, at).next > at) return result()
      } else if (!w || w.id !== body.id || w.version !== body.version) return result('changed')
      if (action === 'retire') data.watch = null
      else if (action === 'revise') {
        const { config } = body
        if (config.source !== w.config.source) return response('invalid')
        if (leased(w, at)) return result('busy')
        // A lapsed reservation keeps its debit and failed outcome. Editing
        // the schedule must never retry it or replenish today's budget.
        if (w.pending) complete(w, undefined, at)
        if (config.interval !== w.config.interval) w.due = at + config.interval * hour
        w.config = config
        w.items = w.items.slice(0, config.keep)
      } else if (action === 'seen') {
        const item = w.items.find((i) => i.tag === body.tag)
        if (!item?.unread) return result('changed')
        item.unread = false
      } else if (action === 'pause' || action === 'resume') {
        if (w.paused === (action === 'pause')) return result('changed')
        w.paused = !w.paused
        delete w.pending
        if (!w.paused) w.due = at
      } else {
        if (w.paused) return result('changed')
        if (leased(w, at)) return result('busy')
        if (data.used >= w.config.budget) return result('limited')
        w.pending = token()
        w.failed = false
        w.lastAttempt = at
        w.due = at + w.config.interval * hour
        data.used++
        launchNow = true
      }
    }
    if (data.watch) data.watch.version = token()
    if (!stored(data, project)) return response('unavailable')
    await checkedDirectory(home, action === 'start', true)
    await checkedDirectory(parent, action === 'start', true)
    await replaceSettings(location, before, JSON.stringify(data))
    if (running && running.pending !== data.watch?.pending) {
      active.delete(dir)
      if (action !== 'finish') running.controller.abort()
    }
    if (launchNow) launch(data.watch)
    return result()
  }

  function enqueue(body) {
    const previous = queues.get(dir) ?? Promise.resolve()
    const task = previous
      .then(() => apply(body))
      .catch((error) => response(error?.code === 'EEXIST' ? 'busy' : 'unavailable'))
    queues.set(dir, task)
    return task.finally(() => {
      if (queues.get(dir) === task) queues.delete(dir)
    })
  }

  return {
    async request(body) {
      try {
        const input = structuredClone(body)
        if (validRequest(input)) return enqueue(input)
      } catch {}
      return response('invalid')
    },
    tick: () => enqueue({ action: 'tick' }),
    async close() {
      closed = true
      const running = active.get(dir)
      if (running?.owner === owner) running.controller.abort()
      await enqueue({ action: 'close' })
      if (active.get(dir)?.owner === owner) active.delete(dir)
    },
  }
}
