import { teamLimits } from '../public/contracts-team.js'

const ranges = {
  workers: [1, teamLimits.members],
  launches: [1, teamLimits.launches],
  turns: [1, teamLimits.turns],
  durationMs: [60000, teamLimits.minutes * 60000],
}
const identifier = (value) =>
  typeof value === 'string' && value.trim() && value.length <= 128 && !/[\p{Cc}\p{Bidi_Control}]/u.test(value)
const refused = (reason) => ({ ok: false, reason })

function approved(input) {
  if (
    !input ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
    Reflect.ownKeys(input).length !== Object.keys(ranges).length
  )
    throw RangeError('Invalid team limits.')
  const limits = {}
  for (const [name, [min, max]] of Object.entries(ranges)) {
    const value = Object.getOwnPropertyDescriptor(input, name)?.value
    if (!Number.isSafeInteger(value) || value < min || value > max)
      throw RangeError('Invalid team limit: ' + name)
    limits[name] = value
  }
  return Object.freeze(limits)
}

// Construct once on approval and keep on the server for the assignment's
// lifetime. Only the first argument is data. The second is a test clock.
export function teamBudget(input, { now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const limits = approved(input)
  if (![now, setTimer, clearTimer].every((fn) => typeof fn === 'function')) throw RangeError('Invalid clock.')
  const startedAt = now()
  const expiresAt = startedAt + limits.durationMs
  if (!Number.isSafeInteger(startedAt) || !Number.isSafeInteger(expiresAt)) throw RangeError('Invalid clock.')
  let state = 'running',
    last = startedAt,
    launches = 0,
    turns = 0,
    timer
  const workers = new Map()
  const keys = new Set() // Only accepted keys, bounded by the launch and turn budgets.
  const ended = () => state !== 'running' && state !== 'paused'

  function terminate(reason) {
    if (ended()) return false
    state = reason
    // A broken clock must not suppress cancellation. A late tick checks ended().
    try {
      clearTimer(timer)
    } catch {
      /* Best effort only. */
    }
    // A synchronous listener can acknowledge a stop and remove its worker.
    // Preserve every pending interruption before invoking any listener.
    const jobs = [...workers.values()].flatMap((w) => [w.turn, w.launch])
    for (const job of jobs) job?.abort(reason)
    return true
  }
  function check() {
    if (ended()) return
    let time
    try {
      time = now()
    } catch {
      return terminate('failed')
    }
    if (!Number.isSafeInteger(time) || time < last) return terminate('failed')
    last = Math.min(expiresAt, time)
    if (time >= expiresAt) terminate('expired')
  }
  timer = setTimer(() => {
    if (ended()) return
    last = expiresAt
    terminate('expired')
  }, limits.durationMs)
  timer?.unref?.()

  // Reserve synchronously before starting any asynchronous provider work.
  // Both launches and turns stay charged even on failure or a lost reply.
  function reserve(key, worker, launch, direct = false) {
    check()
    if (state !== 'running') return refused(state)
    if (!identifier(worker)) return refused('invalid')
    // Direct messages already have a single-use conversation turn. Keep
    // concurrency and expiry checks, without an unbounded set of chat keys.
    if (!direct) {
      if (!identifier(key)) return refused('invalid')
      if (keys.has(key)) return refused('duplicate')
      if (turns >= limits.turns) return refused('turns')
    }
    const current = workers.get(worker)
    if (launch) {
      if (current) return refused('busy')
      if (launches >= limits.launches) return refused('launches')
      if (workers.size >= limits.workers) return refused('workers')
    } else {
      if (!current?.ready) return refused('not-ready')
      if (current.turn) return refused('busy')
    }
    if (!direct) keys.add(key)
    const job = new AbortController()
    const record = launch ? { launch: job, ready: false } : current
    if (launch) {
      launches++
      workers.set(worker, record)
    } else {
      if (!direct) turns++
      record.turn = job
    }
    const owns = () => workers.get(worker) === record && (launch || record.turn === job)
    function ready() {
      check()
      if (!owns() || ended() || record.ready) return false
      record.ready = true
      return true
    }
    // finish() confirms a turn ended or a worker exited. A failed connection
    // cannot make that guarantee: fail() stops the team and keeps the slot.
    function finish() {
      check()
      if (!owns()) return false
      if (launch) {
        workers.delete(worker)
        record.turn?.abort('worker-exited')
      } else record.turn = undefined
      return true
    }
    function fail() {
      check()
      return owns() && terminate('failed')
    }
    return Object.freeze({ ok: true, signal: job.signal, finish, fail, ...(launch && { ready }) })
  }
  function snapshot() {
    check()
    const active = { workers: workers.size, turns: [...workers.values()].filter((w) => w.turn).length }
    const remaining = {
      workers: limits.workers - workers.size,
      launches: limits.launches - launches,
      turns: limits.turns - turns,
      durationMs: expiresAt - last,
    }
    return { state, limits, startedAt, expiresAt, active, remaining, unconfirmed: ended() ? workers.size : 0 }
  }
  function transition(from, to) {
    check()
    if (state !== from) return false
    state = to
    return true
  }
  return Object.freeze({
    snapshot,
    reserveLaunch: (key, worker) => reserve(key, worker, true),
    reserveDirect: (worker) => reserve(undefined, worker, false, true),
    reserveTurn: (key, worker) => reserve(key, worker, false),
    pause: () => transition('running', 'paused'),
    resume: () => transition('paused', 'running'),
    stop() {
      check()
      return terminate('stopped')
    },
  })
}
