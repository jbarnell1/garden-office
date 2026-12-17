import test from 'node:test'
import assert from 'node:assert/strict'
import { teamBudget } from '../lib/team-budget.mjs'

const limits = { workers: 2, launches: 3, turns: 4, durationMs: 60000 }
function example(changes = {}) {
  let time = 100,
    deadline,
    timeout
  const clock = {
    now: () => time,
    setTimer(fn, delay) {
      deadline = time + delay
      timeout = fn
      return 0
    },
    clearTimer(handle) {
      assert.equal(handle, 0)
      timeout = undefined
    },
  }
  const budget = teamBudget({ ...limits, ...changes }, clock)
  return {
    budget,
    advance(ms, deliver = true) {
      time += ms
      if (deliver && time >= deadline) timeout?.()
    },
    pending: () => !!timeout,
  }
}

test('direct chat honours worker identity, pause, concurrency and expiry after automatic work ends', () => {
  const { budget, advance } = example({ turns: 1 })
  assert.equal(budget.reserveDirect('missing').reason, 'not-ready')
  const launch = budget.reserveLaunch('start', 'a')
  launch.ready()
  const automated = budget.reserveTurn('brief', 'a')
  assert.equal(budget.reserveDirect('a').reason, 'busy')
  automated.finish()
  budget.pause()
  assert.equal(budget.reserveDirect('a').reason, 'paused')
  budget.resume()
  assert.equal(budget.reserveTurn('more', 'a').reason, 'turns')
  const direct = budget.reserveDirect('a')
  assert.equal(direct.ok, true)
  assert.equal(budget.snapshot().active.turns, 1)
  assert.equal(budget.snapshot().remaining.turns, 0)
  assert.equal(budget.reserveDirect('a').reason, 'busy')
  advance(60000)
  assert.ok(direct.signal.aborted)
  assert.equal(budget.reserveDirect('a').reason, 'expired')
})

test('Only exact bounded numeric team limits are accepted, frozen and copied', () => {
  for (const [key, min, max] of [
    ['workers', 1, 12],
    ['launches', 1, 24],
    ['turns', 1, 100],
    ['durationMs', 60000, 28800000],
  ]) {
    for (const value of [min - 1, max + 1, min + 0.1, String(min), NaN, Infinity, true, null, undefined])
      assert.throws(() => example({ [key]: value }), RangeError)
    assert.equal(example({ [key]: max }).budget.snapshot().limits[key], max)
  }
  for (const bad of [
    null,
    {},
    [],
    Object.create(limits),
    { ...limits, now: 'fake' },
    { ...limits, onExpire: 'stop' },
  ])
    assert.throws(() => teamBudget(bad), RangeError)
  let read = false
  const getter = {
    ...limits,
    get workers() {
      read = true
      return 8
    },
  }
  assert.throws(() => teamBudget(getter), RangeError)
  assert.equal(read, false)
  const input = { ...limits }
  const budget = teamBudget(input)
  input.turns = 100
  const view = budget.snapshot()
  assert.throws(() => {
    view.limits.turns = 42
  }, TypeError)
  view.remaining.turns = 1000
  assert.equal(budget.snapshot().remaining.turns, limits.turns)
  assert.equal(budget.stop(), true)
})

test('Synchronous launch and turn reservations precede any await, including retries on the same key', async () => {
  const { budget } = example({ workers: 1 })
  const attempts = async (reserve) =>
    Promise.all(
      Array.from({ length: 32 }, async (_, i) => {
        const claim = reserve(i)
        await Promise.resolve()
        return claim
      }),
    )
  const launches = await attempts((i) => budget.reserveLaunch('launch-' + i, 'worker-' + i))
  assert.equal(launches.filter((r) => r.ok).length, 1)
  assert.ok(launches.slice(1).every((r) => r.reason === 'workers'))
  assert.equal(budget.reserveTurn('first', 'worker-0').reason, 'not-ready')
  assert.equal(launches[0].ready(), true)
  const turns = await attempts(() => budget.reserveTurn('first', 'worker-0'))
  assert.ok(turns[0].ok)
  assert.ok(turns.slice(1).every((r) => r.reason === 'duplicate'))
  assert.equal(budget.reserveTurn('second', 'worker-0').reason, 'busy')
  assert.equal(turns[0].finish(), true)
  assert.equal(budget.reserveTurn('first', 'worker-0').reason, 'duplicate')
  assert.equal(budget.reserveLaunch('first', 'another').reason, 'duplicate')
  assert.ok(budget.reserveTurn('second', 'worker-0').ok)
  assert.equal(turns[0].finish(), false)
  assert.deepEqual(budget.snapshot().active, { workers: 1, turns: 1 })
  assert.equal(launches[0].finish(), true)
  assert.ok(budget.reserveLaunch('launch-1', 'worker-1').ok)
  assert.deepEqual(budget.snapshot().remaining, { workers: 0, launches: 1, turns: 2, durationMs: 60000 })
})

test('Capacity returns only on confirmed exit. Old handles cannot release a replacement worker.', () => {
  const { budget } = example({ launches: 2 })
  for (const bad of [null, {}, '', '   ', 1, 'a'.repeat(129), 'a\n']) {
    assert.equal(budget.reserveLaunch(bad, 'seat').reason, 'invalid')
    assert.equal(budget.reserveTurn('turn', bad).reason, 'invalid')
  }
  const first = budget.reserveLaunch('a', 'seat')
  assert.equal(budget.reserveLaunch('b', 'seat').reason, 'busy')
  first.ready()
  const turn = budget.reserveTurn('request', 'seat')
  first.finish()
  assert.equal(turn.signal.reason, 'worker-exited')
  const next = budget.reserveLaunch('b', 'seat')
  next.ready()
  assert.equal(first.finish(), false)
  assert.equal(first.fail(), false)
  assert.equal(turn.finish(), false)
  assert.equal(budget.reserveLaunch('c', 'new').reason, 'launches')
  assert.ok(budget.reserveTurn('followup', 'seat').ok)
  next.finish()
  assert.deepEqual(budget.snapshot().remaining, { workers: 2, launches: 0, turns: 2, durationMs: 60000 })
})

test('Never start another worker or turn once the last available turn is reserved', () => {
  const { budget } = example({ turns: 1 })
  const worker = budget.reserveLaunch('a', 'lead')
  worker.ready()
  const last = budget.reserveTurn('prompt', 'lead')
  assert.equal(budget.reserveLaunch('b', 'review').reason, 'turns')
  assert.equal(last.signal.aborted, false)
  last.finish()
  assert.equal(budget.reserveTurn('more', 'lead').reason, 'turns')
  assert.equal(budget.snapshot().remaining.turns, 0)
})

test('Pause blocks new work without freezing the deadline. Timer interrupts even without a poll.', () => {
  const { budget, advance, pending } = example()
  const worker = budget.reserveLaunch('a', 'lead')
  worker.ready()
  const turn = budget.reserveTurn('prompt', 'lead')
  budget.pause()
  advance(10000)
  assert.equal(budget.reserveLaunch('b', 'review').reason, 'paused')
  assert.equal(budget.reserveTurn('b', 'lead').reason, 'paused')
  assert.equal(turn.signal.aborted, false)
  assert.equal(budget.resume(), true)
  assert.equal(budget.snapshot().remaining.durationMs, 50000)
  const review = budget.reserveLaunch('b', 'review')
  let interrupts = 0
  for (const job of [worker, turn, review])
    job.signal.addEventListener('abort', () => {
      interrupts++
      assert.equal(budget.resume(), false)
      assert.equal(budget.reserveLaunch('retry', 'other').reason, 'expired')
    })
  worker.signal.addEventListener('abort', () => worker.finish())
  budget.pause()
  advance(50000)
  assert.equal(interrupts, 3)
  assert.equal(pending(), false)
  assert.equal(budget.snapshot().unconfirmed, 1)
  assert.equal(budget.snapshot().remaining.durationMs, 0)
  assert.equal(review.ready(), false)
  assert.equal(budget.stop(), false)
  assert.equal(review.finish(), true)
  assert.equal(budget.snapshot().unconfirmed, 0)
  assert.equal(interrupts, 3)
})

test('A delayed timer, a reversed clock or a lost session cannot create extra work', () => {
  for (const reason of ['expired', 'failed', 'rollback', 'stopped']) {
    const { budget, advance, pending } = example()
    const worker = budget.reserveLaunch('a', 'lead')
    worker.ready()
    const turn = budget.reserveTurn('prompt', 'lead')
    if (reason === 'expired') advance(60000, false)
    if (reason === 'rollback') advance(-1)
    if (reason === 'failed') assert.equal(turn.fail(), true)
    if (reason === 'stopped') assert.equal(budget.stop(), true)
    const expected = reason === 'rollback' ? 'failed' : reason
    assert.equal(budget.reserveLaunch('b', 'helper').reason, expected)
    assert.equal(turn.signal.reason, expected)
    assert.equal(worker.signal.reason, expected)
    assert.equal(pending(), false)
    assert.equal(budget.resume(), false)
    assert.equal(budget.snapshot().unconfirmed, 1)
    assert.equal(turn.finish(), true)
    assert.equal(budget.snapshot().unconfirmed, 1)
    worker.finish()
    assert.equal(budget.snapshot().unconfirmed, 0)
    assert.equal(budget.snapshot().remaining.turns, 3)
    assert.equal(budget.snapshot().remaining.launches, 2)
  }
})

test('A clock failure still requests interruption and closes the gate', () => {
  assert.throws(() => teamBudget(limits, { setTimer: 'forbidden' }), RangeError)
  let broken = false
  const fail = () => {
    throw Error('Clock unavailable.')
  }
  const budget = teamBudget(limits, { now: () => (broken ? fail() : 0), setTimer: () => 0, clearTimer: fail })
  const launch = budget.reserveLaunch('first', 'worker')
  broken = true
  assert.equal(launch.ready(), false)
  assert.equal(launch.signal.reason, 'failed')
  assert.equal(budget.snapshot().unconfirmed, 1)
  assert.equal(budget.reserveTurn('a', 'worker').reason, 'failed')
  launch.finish()
  assert.equal(budget.snapshot().unconfirmed, 0)
})
