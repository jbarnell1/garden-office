import assert from 'node:assert/strict'
import test from 'node:test'
import { frameClock, frameRate } from '../public/frame-clock.js'

function fixture(draw) {
  const queue = new Map()
  let serial = 0
  const schedule = (cb) => {
    assert.equal(queue.size, 0, 'only one pending animation callback')
    queue.set(serial, cb)
    return serial++
  }
  return {
    ...frameClock(draw, schedule, (id) => queue.delete(id)),
    queue,
    tick(wall) {
      const entry = queue.entries().next().value
      if (!entry) return
      queue.delete(entry[0])
      entry[1](wall)
    },
  }
}

test('still scenes wake exactly once for layout, artwork or profile changes, including during a render', () => {
  const observed = []
  const clock = fixture((dt, dirty) => {
    observed.push({ dt, dirty })
    if (observed.length === 2) clock.invalidate()
    return 0
  })
  clock.invalidate()
  clock.invalidate()
  clock.tick(0)
  assert.equal(clock.queue.size, 0)
  clock.invalidate()
  clock.tick(60000)
  clock.tick(60016)
  assert.deepEqual(observed, Array(3).fill({ dt: 0, dirty: true }))
  assert.equal(clock.queue.size, 0)
})

test('overlapping holds cannot wake a hidden or lost canvas or advance a suspended lift', () => {
  const steps = []
  const clock = fixture((dt) => {
    steps.push(dt)
    return 60
  })
  clock.invalidate()
  clock.tick(0)
  clock.tick(20)
  for (const hold of ['away', 'outside', 'hidden', 'display', 'context']) clock.suspend(hold, true)
  for (const hold of ['hidden', 'context', 'outside', 'away']) {
    clock.suspend(hold, false)
    clock.invalidate()
    assert.equal(clock.queue.size, 0)
  }
  clock.suspend('display', false)
  clock.tick(5_000_000)
  clock.tick(5_000_200)
  assert.deepEqual(steps, [0, 0.02, 0, 0.08])
})

test('a new interaction bypasses ambient throttling on the next refresh', () => {
  const frames = []
  const clock = fixture((_, dirty) => {
    frames.push(dirty)
    return 15
  })
  clock.invalidate()
  clock.tick(0)
  clock.tick(17)
  clock.invalidate()
  clock.tick(34)
  clock.tick(67)
  clock.tick(101)
  assert.deepEqual(frames, [true, true, false])
})

test('frame limits remain stable on standard and high-refresh displays without changing playback time', () => {
  for (const display of [60, 90, 120, 144]) {
    for (const target of [15, 20, 24, 30, 60]) {
      let frames = 0
      let elapsed = 0
      const clock = fixture((dt) => {
        frames++
        elapsed += dt
        return target
      })
      clock.invalidate()
      for (let i = 0; i <= display * 10; i++) clock.tick((i * 1000) / display)
      assert.equal(frames, 1 + target * 10)
      assert.ok(Math.abs(elapsed - 10) < 0.001)
    }
  }
})

test('active travel keeps priority over compact, unfocused and battery modes', () => {
  const state = { focused: true, animated: true }
  assert.equal(frameRate(state), 30)
  assert.equal(frameRate({ ...state, campus: true }), 24)
  assert.equal(frameRate({ ...state, quiet: true }), 20)
  assert.equal(frameRate({ ...state, focused: false }), 20)
  assert.equal(frameRate({ ...state, reserve: true }), 15)
  assert.equal(frameRate({ ...state, reserve: true, quiet: true, moving: true }), 60)
  assert.equal(frameRate({ ...state, animated: false }), 0)
})
