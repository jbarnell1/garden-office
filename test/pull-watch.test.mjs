import test from 'node:test'
import assert from 'node:assert/strict'
import { copyPull, createPullWatch, followMinutes, pullLink } from '../public/pull-watch.js'
import { pullCue, pullResult } from '../public/pull.js'

const minute = 60_000

test('copy the PR alone after a fresh match and one local recheck, without a new GitHub query', async () => {
  const { tree, scope, repo } = target
  const ready = { status: 'ready', scope, repo }
  const copies = []
  const reads = []
  const copy = (changes = {}, options = {}) =>
    copyPull({ ...target, ...changes }, match(1000), {
      read: async (body) => {
        reads.push(body)
        return ready
      },
      active: () => true,
      write: async (link) => copies.push(link),
      now: () => 1500,
      ...options,
    })
  assert.equal(await copy(), 'copied')
  assert.deepEqual(reads, [{ tree }])
  for (const patch of [
    { demo: true },
    { number: 41 },
    { scope: null },
    { repo: 'EXAMPLE.com/path' },
    { repo: 'test/..' },
    { repo: 'x/y?secret' },
    { repo: 'a/b#fragment' },
  ])
    assert.equal(await copy(patch), 'expired')
  assert.equal(pullLink(target, { status: 'different', number: 42 }), undefined)
  assert.equal(await copy({}, { now: () => 61000 }), 'expired')
  assert.equal(reads.length, 1)
  assert.equal(await copy({ scope: 'old-head' }), 'changed')
  assert.equal(await copy({ repo: 'New/remote' }), 'changed')
  assert.equal(
    await copy(
      {},
      {
        read: async () => {
          throw Error('offline')
        },
      },
    ),
    'unavailable',
  )
  assert.equal(
    await copy(
      {},
      {
        write: async () => {
          throw Error('denied')
        },
      },
    ),
    'denied',
  )
  let active = true
  assert.equal(
    await copy(
      {},
      {
        active: () => active,
        read: async () => {
          active = false
          return ready
        },
      },
    ),
    'expired',
  )
  assert.deepEqual(copies, ['https://github.com/Canopy/calendar/pull/42'])
})
const target = {
  repo: 'Canopy/calendar',
  tree: 'worktree',
  scope: 'opaque-checkout',
  number: 42,
  demo: false,
}
const match = (at) => ({
  status: 'matched',
  state: 'OPEN',
  number: 42,
  review: 'REVIEW_REQUIRED',
  checks: { passed: 4, pending: 1 },
  at,
})

function fixture() {
  let time = Date.UTC(2026, 10, 2),
    visible = true,
    alarm
  const now = () => time
  const controller = {
    calls: [],
    read: async () => match(time),
    setVisible(value) {
      visible = value
      return watch.visibility()
    },
    delay() {
      return alarm?.at - time
    },
    scheduled() {
      return Boolean(alarm)
    },
    wait(ms) {
      time += ms
    },
    tick() {
      assert.ok(alarm)
      time = Math.max(time, alarm.at)
      const fn = alarm.fn
      alarm = undefined
      return fn()
    },
    result(overrides) {
      return { ...match(time), ...overrides }
    },
    start() {
      assert.equal(watch.start(target, match(time)), true)
    },
  }
  const watch = createPullWatch({
    now,
    active: () => visible,
    schedule(fn, delay) {
      assert.ok(!alarm, 'only one timer is allowed')
      return (alarm = { fn, at: time + delay })
    },
    cancel(timer) {
      if (timer === alarm) alarm = undefined
    },
    read(body, signal) {
      controller.calls.push({ body, signal })
      return controller.read(body, signal)
    },
  })
  return Object.assign(controller, { watch })
}

test('only an explicit, fresh, open PR can start a single foreground watch', async () => {
  const f = fixture()
  const { watch } = f
  assert.equal(f.scheduled(), false)
  watch.visibility()
  assert.equal(f.calls.length, 0)
  for (const invalid of [
    { status: 'different' },
    { status: 'changed' },
    { status: 'missing' },
    { state: 'CLOSED' },
    { state: 'MERGED' },
    { number: 41 },
    { at: 0 },
    { at: NaN },
  ])
    assert.equal(watch.start(target, f.result(invalid)), false)
  f.setVisible(false)
  assert.equal(watch.start(target, f.result()), false)
  f.setVisible(true)
  assert.equal(watch.start({ ...target, scope: null }, f.result()), false)
  assert.equal(f.scheduled(), false)
  assert.equal(watch.start(target, f.result({ state: 'DRAFT' })), true)
  assert.equal(watch.start({ ...target, tree: 'sibling' }, f.result()), false)
  assert.equal(f.calls.length, 0)
  assert.equal(f.delay(), minute)
  await f.tick()
  assert.deepEqual(f.calls[0].body, { tree: target.tree, scope: target.scope, number: 42 })
  assert.equal(watch.current.target.tree, target.tree)
  assert.equal(f.delay(), minute)
  watch.step()
  assert.deepEqual(watch.current.result.checks, { passed: 4, pending: 1 })
  watch.clear()
  assert.equal(f.scheduled(), false)
  assert.equal(watch.current, undefined)
})

test('a blur masks results and throttles refocus. A stop discards late work across project changes', async () => {
  const f = fixture()
  const { watch } = f
  const modes = []
  const unsubscribe = watch.subscribe((state) => modes.push(state?.mode))
  f.start()
  f.wait(10_000)
  f.setVisible(false)
  assert.equal(watch.current.result, undefined)
  assert.equal(f.scheduled(), false)
  f.setVisible(true)
  assert.equal(f.delay(), 50_000)
  let finish
  f.read = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  const interrupted = f.tick()
  assert.equal(f.scheduled(), false)
  assert.equal(watch.current.result, undefined)
  f.setVisible(false)
  assert.equal(f.calls[0].signal.aborted, true)
  f.wait(2 * minute)
  assert.equal(f.scheduled(), false)
  const first = finish
  const late = f.setVisible(true)
  f.setVisible(true)
  assert.equal(f.calls.length, 2)
  first(f.result({ review: 'APPROVED' }))
  await interrupted
  assert.equal(watch.current.mode, 'reading')
  assert.equal(f.scheduled(), false)
  watch.clear()
  assert.equal(f.calls[1].signal.aborted, true)
  unsubscribe()
  watch.start({ ...target, tree: 'other' }, f.result())
  finish({ status: 'changed' })
  await late
  assert.equal(watch.current.target.tree, 'other')
  assert.equal(watch.current.mode, 'following')
  assert.deepEqual(modes, ['following', 'paused', 'waiting', 'reading', 'paused', 'reading', undefined])
})

test('a changed checkout interrupts pending checks without replacing the approved scope', async () => {
  const f = fixture()
  f.start()
  f.watch.checkScope('other', 'elsewhere')
  f.watch.checkScope(target.tree, target.scope)
  assert.ok(f.scheduled())
  const request = f.tick()
  f.watch.checkScope(target.tree, 'new head')
  await request
  assert.equal(f.calls[0].signal.aborted, true)
  assert.equal(f.watch.current.reason, 'changed')
  assert.equal(f.watch.current.result, undefined)
  assert.equal(f.scheduled(), false)
})

test('only known interruptions retry with bounded backoff and no inherited verdict', async () => {
  const f = fixture()
  f.start()
  f.read = async () => ({ status: 'busy' })
  await f.tick()
  assert.equal(f.delay(), 2 * minute)
  assert.equal(f.watch.current.result, undefined)
  f.read = async () => {
    throw Error('offline')
  }
  await f.tick()
  assert.equal(f.delay(), 4 * minute)
  f.read = async () => f.result()
  await f.tick()
  assert.equal(f.delay(), minute)
  f.read = async () => ({ status: 'timeout' })
  await f.tick()
  assert.equal(f.delay(), 2 * minute)
  await f.tick()
  assert.equal(f.delay(), 4 * minute)
  await f.tick()
  assert.equal(f.scheduled(), false)
  assert.equal(f.watch.current.mode, 'stopped')
  assert.equal(f.watch.current.reason, 'timeout')
})

test('unverified results, revoked access, closed and merged PRs end following immediately', async () => {
  for (const patch of [
    { status: 'unauthenticated' },
    { status: 'missing' },
    { status: 'unavailable' },
    { status: 'different' },
    { status: 'unsupported' },
    { status: 'cancelled' },
    { status: 'changed' },
    { number: 43 },
    { state: 'CLOSED' },
    { state: 'MERGED' },
    { at: 1 },
  ]) {
    const f = fixture()
    f.start()
    f.read = async () => f.result(patch)
    await f.tick()
    f.setVisible(false)
    f.setVisible(true)
    assert.equal(f.watch.current.mode, 'stopped')
    assert.equal(f.watch.current.result, undefined)
    assert.equal(f.scheduled(), false)
  }
})

test('an active, sleeping or backgrounded watch cannot outlive its opt-in', async () => {
  for (const scenario of ['active', 'sleep', 'background', 'late']) {
    const f = fixture()
    f.start()
    if (scenario === 'active') {
      for (let i = 0; i < followMinutes; i++) await f.tick()
      assert.equal(f.calls.length, followMinutes - 1)
    } else if (scenario === 'late') {
      f.read = async () => {
        f.wait(followMinutes * minute)
        return f.result()
      }
      await f.tick()
    } else {
      if (scenario === 'background') f.setVisible(false)
      f.wait(followMinutes * minute)
      if (scenario === 'background') f.setVisible(true)
      else await f.tick()
      assert.equal(f.calls.length, 0)
    }
    assert.equal(f.scheduled(), false)
    assert.equal(f.watch.current.reason, 'expired')
    assert.equal(f.watch.current.result, undefined)
  }
})

test('demo updates are manual and passing checks are independent of approval', () => {
  const f = fixture()
  assert.ok(f.watch.start({ ...target, demo: true }, f.result()))
  f.setVisible(false)
  f.setVisible(true)
  f.watch.step()
  const first = pullResult(f.watch.current.result)
  assert.match(first, /Checks passed/)
  assert.match(first, /Review required/)
  f.watch.step()
  const second = pullResult(f.watch.current.result)
  assert.match(second, /Checks passed/)
  assert.match(second, /Changes requested/)
  assert.doesNotMatch(second, /Approved/)
  assert.equal(f.scheduled(), false)
  assert.equal(f.calls.length, 0)
  f.watch.clear()
  f.watch.step()
  assert.equal(f.watch.current, undefined)
})

test('the lantern reports the pull request, never a stale result or a person', () => {
  const at = { number: 42, tree: 'aa' }
  const result = (checks, review) => ({ status: 'matched', number: 42, state: 'OPEN', checks, review, at: 1 })
  const cue = (mode, value, last) => {
    const { tone, title } = pullCue({ target: at, mode, ...value }, last)
    return [tone, title]
  }
  assert.equal(pullCue(undefined, { target: at, tone: 'clear' }), undefined)
  assert.deepEqual(cue('following', { result: result({ passed: 3 }, 'APPROVED') }), ['clear', 'PR #42 · Checks passed · Approved'])
  assert.deepEqual(cue('following', { result: result({ passed: 3, pending: 1 }) }), ['busy', 'PR #42 · Checks in progress'])
  assert.equal(cue('following', { result: result({ passed: 3, failed: 1 }) })[0], 'trouble')
  // Passing checks don't settle a review that asked for changes.
  assert.deepEqual(cue('following', { result: result({ passed: 3 }, 'CHANGES_REQUESTED') }), [
    'trouble',
    'PR #42 · Checks passed · Changes requested',
  ])
  const last = pullCue({ target: at, mode: 'following', result: result({ passed: 3 }) })
  // A routine check keeps the light and says it is checking.
  assert.deepEqual(cue('reading', {}, last), ['clear', 'PR #42 · Checking…'])
  assert.equal(cue('reading', {}, { ...last, target: { ...at } })[0], 'busy')
  // Anything that hides the result puts the light out, and it stays out.
  for (const mode of ['paused', 'waiting', 'retry']) assert.equal(cue(mode, { minutes: 2 }, last)[0], 'quiet')
  assert.deepEqual(cue('stopped', { reason: 'different' }, last), ['quiet', 'PR #42 · Following stopped'])
  const paused = pullCue({ target: at, mode: 'paused' }, last)
  assert.equal(cue('reading', {}, paused)[0], 'quiet')
})
