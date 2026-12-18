import { acceptBulletin, remoteStatus } from './resident-remote.mjs'
import { randomBytes } from 'node:crypto'
import { isOpaque } from '../observer/events.mjs'
import { residentStore, residentTime, residentFields as only } from './resident-store.mjs'
import { releaseInfo, validWatchConfig, validReleaseTag } from '../public/release-info.js'
import { validTrial } from '../public/contracts-trial.js'
import { validTopics } from '../public/contracts-finding.js'

const hour = 3600000
const token = () => randomBytes(12).toString('hex')
const localDay = (ms) => new Date(ms).setHours(0, 0, 0, 0)
// A crash after the durable debit must not immediately repeat the request.
// Give the bounded reader time to settle, then allow an explicit retry.
const leased = (w, at) => w.pending && at < w.lastAttempt + 5 * 60000

function validRequest(body) {
  if (body?.action === 'pair' || body?.action === 'syncWorker') {
    if (typeof body.raw !== 'string' || body.raw.length > 32768) return false
    if (body.action === 'pair')
      return (
        only(body, ['action', 'raw', 'fingerprint', 'source', 'topics', 'keep', 'quietDesk']) &&
        isOpaque(body.fingerprint) &&
        typeof body.source === 'string' &&
        typeof body.topics === 'boolean' &&
        typeof body.quietDesk === 'boolean' &&
        [1, 5, 10].includes(body.keep)
      )
    return only(body, ['action', 'raw', 'id', 'version']) && isOpaque(body.id) && isOpaque(body.version)
  }
  if (body?.action === 'status') return only(body, ['action'])
  if (body?.action === 'start') return only(body, ['action', 'config']) && validWatchConfig(body.config)
  if (!isOpaque(body?.id) || !isOpaque(body?.version)) return false
  const keys = ['action', 'id', 'version']
  if (body.action === 'revise') return only(body, [...keys, 'config']) && validWatchConfig(body.config)
  if (body.action === 'discussion')
    return only(body, [...keys, 'discussion']) && (body.discussion === null || isOpaque(body.discussion))
  if (body.action === 'measure')
    return (
      only(body, [...keys, 'tag', 'trial']) &&
      validReleaseTag(body.tag) &&
      (body.trial === null || validTrial(body.trial))
    )
  if (body.action === 'decide')
    return (
      only(body, [...keys, 'tag', 'decision']) &&
      validReleaseTag(body.tag) &&
      ['defer', 'keep', null].includes(body.decision)
    )
  if (body.action === 'seen') return only(body, [...keys, 'tag']) && validReleaseTag(body.tag)
  if (body.action === 'follow')
    return (
      only(body, [...keys, 'tag', 'follow']) && validReleaseTag(body.tag) && typeof body.follow === 'boolean'
    )
  return ['run', 'pause', 'resume', 'retire'].includes(body.action) && only(body, keys)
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
  const watch = {
    id,
    version,
    config,
    items,
    used: data.used,
    ...(data.watch.remote ? remoteStatus(data.watch.remote, at) : schedule(data, at)),
  }
  if (data.watch.discussion) watch.discussion = data.watch.discussion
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
  if (release.empty === true) return
  const { tag, published, topics } = release
  // The first opted-in check may enrich the latest sighting, preserving its
  // original timestamp and read state. Only match the exact release.
  const latest = w.items[0]
  if (topics && latest?.tag === tag && latest.published === published) latest.topics = topics
  // A lagging mirror must not re-announce an earlier, already evicted tag.
  if (w.items.some((item) => item.tag === tag) || published < latest?.published) return
  w.items.unshift({ tag, published, at, unread: true, ...(topics && { topics }) })
  w.items.length = Math.min(w.items.length, w.config.keep)
}

// Only live reader handles are process-local. Persist the reservation first.
const active = new Map()
export async function resident(project, { read, canDiscuss, now = Date.now, home }) {
  if (!isOpaque(project) || typeof read !== 'function' || typeof now !== 'function') throw RangeError()
  const { key, transaction } = residentStore(project, home)
  const owner = Symbol()
  let closed = false

  function launch({ pending, config }) {
    const controller = new AbortController()
    active.set(key, { owner, pending, controller })
    // If shutdown raced the durable debit, the queued close will retire the
    // reservation. Do not open a new connection after shutdown was requested.
    if (closed) return
    const fetchRelease = async () => {
      try {
        const optedIn = config.topics === true
        const item = optedIn
          ? await read(config.source, controller.signal, true)
          : await read(config.source, controller.signal)
        if (config.source === 'papers' && item?.empty === true) return { empty: true }
        const release = releaseInfo(config.source, item)
        if (!release || !optedIn || !Object.hasOwn(item, 'topics')) return release
        if (!validTopics(item.topics)) return
        return { ...release, topics: [...item.topics] }
      } catch {
        return undefined
      }
    }
    fetchRelease().then((release) => {
      if (!closed && !controller.signal.aborted) return enqueue({ action: 'finish', pending, release })
    })
  }

  async function apply(body, saved, save) {
    const { action } = body
    const at = now()
    if (!residentTime(at) || (closed && action !== 'close') || body.signal?.aborted)
      return response('unavailable')
    const today = localDay(at)
    const data = saved ?? { project, day: today, used: 0, watch: null }
    if (today > data.day) {
      data.used = 0
      data.day = today
    }
    const w = data.watch
    const result = (status = 'ok') => response(status, data, at)
    const running = active.get(key)
    let launchNow = false
    if (action === 'status') return result()
    if (action === 'pair' || action === 'syncWorker') {
      const accepted = acceptBulletin(data, body, at, token)
      if (accepted !== 'ok') return result(accepted)
    } else if (w?.remote && !['seen', 'follow', 'decide', 'retire', 'discussion'].includes(action)) {
      return result(action === 'tick' || action === 'close' ? 'ok' : 'changed')
    } else if (action === 'start') {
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
      else if (action === 'discussion') {
        if ((w.discussion ?? null) === body.discussion) return result('changed')
        if (body.discussion === null) delete w.discussion
        else {
          const verified = await canDiscuss?.(body.discussion)
          if (closed || body.signal?.aborted) return response('unavailable')
          if (verified !== true) return result('changed')
          w.discussion = body.discussion
        }
      } else if (action === 'revise') {
        const { config } = body
        if (config.source !== w.config.source) return response('invalid')
        if (leased(w, at)) return result('busy')
        // A lapsed reservation keeps its debit and failed outcome. Editing
        // the schedule must never retry it or replenish today's budget.
        if (w.pending) complete(w, undefined, at)
        if (config.interval !== w.config.interval) w.due = at + config.interval * hour
        w.config = config
        w.items = w.items.slice(0, config.keep)
        if (config.topics !== true)
          for (const item of w.items) {
            delete item.topics
            delete item.trial
          }
      } else if (['seen', 'follow', 'decide', 'measure'].includes(action)) {
        const item = w.items.find((i) => i.tag === body.tag)
        if (!item) return result('changed')
        if (action === 'measure') {
          if (w.remote || w.config.source !== 'papers' || !item.topics?.length) return result('changed')
          if (body.trial === null) delete item.trial
          else item.trial = body.trial
        } else if (action === 'seen') {
          if (!item.unread) return result('changed')
          item.unread = false
        } else if (action === 'decide') {
          if ((item.decision ?? null) === body.decision) return result('changed')
          if (body.decision === null) delete item.decision
          else {
            item.decision = body.decision
            item.unread = false
            if (item.decision === 'defer') item.follow = true
            else delete item.follow
          }
        } else {
          if ((item.follow === true) === body.follow) return result('changed')
          delete item.decision
          if (body.follow) item.follow = true
          else delete item.follow
        }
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
    if (data.watch && (action !== 'syncWorker' || !data.watch.version)) data.watch.version = token()
    await save(data)
    if (running && running.pending !== data.watch?.pending) {
      active.delete(key)
      if (action !== 'finish') running.controller.abort()
    }
    if (launchNow) launch(data.watch)
    return result()
  }

  function enqueue(body) {
    return transaction((saved, save) => apply(body, saved, save)).catch((error) =>
      response(error?.code === 'EEXIST' ? 'busy' : 'unavailable'),
    )
  }

  return {
    async request(body, signal) {
      try {
        const input = structuredClone(body)
        if (validRequest(input)) {
          if (['discussion', 'pair', 'syncWorker'].includes(input.action)) input.signal = signal
          return enqueue(input)
        }
      } catch {}
      return response('invalid')
    },
    tick: () => enqueue({ action: 'tick' }),
    async close() {
      closed = true
      const running = active.get(key)
      if (running?.owner === owner) running.controller.abort()
      await enqueue({ action: 'close' })
      if (active.get(key)?.owner === owner) active.delete(key)
    },
  }
}
