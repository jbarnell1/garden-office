import { reviewChanges } from './review-beat.js'

// One opt-in per project window. No persistence, host hooks or timers until
// a user chooses a verified, open PR. Demo transitions are entirely manual.
const minute = 60_000
export const followMinutes = 30
const retryable = new Set(['busy', 'network', 'timeout'])

export const openPull = (data) => data?.status === 'matched' && ['OPEN', 'DRAFT'].includes(data.state)

function fresh(data, target, now) {
  return (
    data?.number === target.number &&
    data.checks &&
    Number.isFinite(data.at) &&
    data.at <= now + 2000 &&
    now - data.at < minute
  )
}

// A matched result contains no URL. Build a link only to the reviewed
// GitHub.com slug. Re-reading {tree} consults local Git, never the CLI API.
export function pullLink(target, result) {
  const { demo, repo, number } = target
  if (
    demo !== false ||
    result?.status !== 'matched' ||
    result.number !== number ||
    !Number.isInteger(number) ||
    number < 1 ||
    number > 999999999 ||
    typeof repo !== 'string' ||
    !/^[a-z0-9][a-z0-9-]{0,38}\/(?!\.+$)[\w.-]{1,100}$/i.test(repo)
  )
    return
  return 'https://github.com/' + repo + '/pull/' + number
}

export async function copyPull(target, result, { read, active, write, now = Date.now }) {
  const link = pullLink(target, result)
  if (!link || !target.scope || !fresh(result, target, now()) || !active()) return 'expired'
  const current = await read({ tree: target.tree }).catch(() => null)
  if (!active() || !fresh(result, target, now())) return 'expired'
  if (current?.status !== 'ready') return 'unavailable'
  if (current.scope !== target.scope || current.repo !== target.repo) return 'changed'
  try {
    await write(link)
    return 'copied'
  } catch {
    return 'denied'
  }
}

export function createPullWatch({
  read,
  active = () => true,
  now = Date.now,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  const listeners = new Set()
  const describe = reviewChanges()
  let current, timer, pending, deadline, next, failures

  function publish(value) {
    const beat = describe(value)
    if (value) {
      if (beat) value.beat = beat
      else delete value.beat
    }
    current = value
    for (const listener of listeners) listener(value)
  }

  function interrupt() {
    cancel(timer)
    timer = undefined
    pending?.abort()
    pending = undefined
  }

  function clear() {
    interrupt()
    if (current) publish(undefined)
  }

  function finish(reason) {
    interrupt()
    // Keep only an explanation, never a stale green desk lamp.
    publish({ target: current.target, mode: 'stopped', reason })
  }

  function queue() {
    cancel(timer)
    timer = schedule(refresh, Math.max(0, Math.min(next, deadline) - now()))
  }

  function visibility() {
    if (!current || current.target.demo || current.mode === 'stopped') return
    if (now() >= deadline) return finish('expired')
    if (!active()) {
      interrupt()
      if (current.mode !== 'paused') publish({ target: current.target, mode: 'paused' })
    } else if (current.mode === 'paused') {
      // Switching windows repeatedly must not generate extra requests.
      if (now() >= next) return refresh()
      queue()
      publish({ target: current.target, mode: 'waiting' })
    }
  }

  async function refresh() {
    if (!current || current.mode === 'stopped' || current.target.demo || pending) return
    if (!active() || now() >= deadline) return visibility()
    if (now() < next) return queue()
    const { target } = current
    const { tree, scope, number } = target
    const job = new AbortController()
    pending = job
    next = now() + minute
    publish({ target, mode: 'reading' })
    if (job.signal.aborted) return
    let result
    try {
      result = await read({ tree, scope, number }, job.signal)
    } catch {
      result = { status: 'network' }
    }
    if (job.signal.aborted) return
    pending = undefined
    if (!active() || now() >= deadline) return visibility()
    if (retryable.has(result?.status) && ++failures <= 2) {
      const minutes = 2 ** failures
      next = now() + minutes * minute
      queue()
      publish({ target, mode: 'retry', minutes })
      return
    }
    if (result?.status !== 'matched') return finish(result?.status || 'unavailable')
    if (!fresh(result, target, now())) return finish('unavailable')
    if (!openPull(result)) return finish(result.state)
    failures = 0
    next = Math.max(next, Math.min(now(), result.at) + minute)
    queue()
    publish({ target, mode: 'following', result })
  }

  function start(target, result) {
    if (
      current ||
      !target?.scope ||
      !target.repo ||
      typeof target.demo !== 'boolean' ||
      !openPull(result) ||
      (!target.demo && (!active() || !fresh(result, target, now()))) ||
      result.number !== target.number
    )
      return false
    if (!target.demo) {
      failures = 0
      deadline = now() + followMinutes * minute
      next = Math.min(now(), result.at) + minute
      queue()
    }
    publish({ target: { ...target }, mode: 'following', result })
    return true
  }

  function step() {
    if (!current?.target.demo || current.mode !== 'following') return
    const { result } = current
    const passed = Object.values(result.checks).reduce((n, count) => n + count, 0)
    const review =
      result.checks.passed < passed
        ? result.review
        : result.review === 'CHANGES_REQUESTED'
          ? 'REVIEW_REQUIRED'
          : 'CHANGES_REQUESTED'
    publish({ ...current, result: { ...result, checks: { passed }, review, at: now() } })
  }

  return {
    get current() {
      return current
    },
    start,
    clear,
    visibility,
    step,
    checkScope(tree, scope, reason = 'changed') {
      if (
        current &&
        current.target.tree === tree &&
        current.mode !== 'stopped' &&
        current.target.scope !== scope
      )
        finish(reason)
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}
