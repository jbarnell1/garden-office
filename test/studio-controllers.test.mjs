import test from 'node:test'
import assert from 'node:assert/strict'
import { bindCameraInput } from '../public/camera-controller.js'
import { landscapeController } from '../public/landscape-controller.js'
import { standupController } from '../public/standup-controller.js'

function theater(motion = true) {
  const frames = []
  const seats = new Map([['a', { level: 2, index: 3 }]])
  let floor = 0
  const playback = standupController({
    level: () => floor,
    motion: () => motion,
    locate: (id) => seats.get(id),
    present(level, speaker) {
      frames.push([level, speaker])
      floor = level
    },
    finish: () => playback.end(),
    refresh() {},
  })
  return { frames, seats, playback }
}
const rows = [
  { id: 'first', personId: 'a', text: 'A', ids: ['one'] },
  { id: 'second', personId: 'b', text: 'B', ids: ['two'] },
]

test('standup resolves speakers again after interruption and restores only the new camera bookmark', () => {
  const { playback, frames, seats } = theater()
  playback.start(rows, { story: true, restore: 'first view' })
  playback.tick(8)
  assert.deepEqual(frames, [
    [2, 3],
    [2, -1],
  ])
  playback.remember()
  assert.equal(playback.end(), 'first view')
  assert.equal(playback.presented.size, 0)
  seats.set('b', { level: 1, index: 2 })
  playback.start([], { story: true, restore: 'new view' })
  assert.deepEqual(frames.at(-1), [1, 2])
  assert.equal(playback.end(), 'new view')
  assert.deepEqual([...playback.presented], ['first', 'second'])
  assert.equal(playback.offer({ moments: rows }, true), false)
})

test('reduced motion keeps standup manual and never follows a speaker to a different floor', () => {
  const { playback, frames } = theater(false)
  playback.start(rows, { story: false })
  playback.tick(60)
  assert.deepEqual(frames, [[0, -1]])
  playback.advance()
  assert.equal(playback.row.id, 'second')
  playback.advance()
  assert.equal(playback.current, null)
})

test('branch changes expire interrupted highlights and a withdrawn review cannot resume', () => {
  const { playback } = theater()
  playback.start(rows, { story: true })
  playback.remember()
  playback.end()
  playback.reconcile([{ id: 'one' }, { id: 'two', branchChanged: true }], [], {}, true)
  assert.equal(playback.saved, null)
  playback.start([{ ...rows[0], reviewBeat: true }], { story: true })
  playback.reviewChanged({ mode: 'paused' })
  assert.equal(playback.row.id, 'first')
  playback.reviewChanged({ mode: 'stopped' })
  assert.equal(playback.current, null)
})

test('rewinding to the same row cannot revive its pending desk visit', async () => {
  const { playback } = theater()
  const target = { session: 'a', turn: 'example' }
  playback.start([{ ...rows[0], reply: target }, rows[1]], { story: false })
  let check
  const pending = playback.visit(
    'reply',
    async (reply, valid) => {
      assert.equal(reply, target)
      check = valid
      return false
    },
    () => true,
  )
  assert.equal(check(), true)
  playback.advance()
  playback.seek(0, true)
  assert.equal(check(), false)
  await pending
  assert.ok(!playback.row.withdrawn)
  await playback.visit(
    'reply',
    async () => false,
    () => true,
  )
  assert.equal(playback.row.withdrawn, true)
})

test('resuming a story during a lookup allows a fresh visit without duplicating it', async () => {
  const { playback } = theater()
  playback.start([{ ...rows[0], reply: { session: 'a', turn: 'example' } }], { story: true })
  const checks = []
  const visit = () =>
    playback.visit(
      'reply',
      async (_, valid) => {
        checks.push(valid)
        return true
      },
      () => true,
    )
  const first = visit()
  playback.remember()
  playback.end()
  playback.start([], { story: true })
  const second = visit()
  await Promise.all([first, second, visit()])
  assert.deepEqual(
    checks.map((valid) => valid()),
    [false, true],
  )
})

test('a late landscape texture stays cached without replacing the active region', async () => {
  const options = { region: 'socal', sky: 'partly', season: 'Summer', minute: 720, motion: false }
  const loads = new Map()
  let paints = 0
  const landscape = landscapeController({
    options,
    modal: new EventTarget(),
    invalidate: () => paints++,
    loadView: (region) => new Promise((resolve) => loads.set(region, resolve)),
  })
  landscape.refresh()
  options.region = 'atlantic'
  landscape.refresh()
  loads.get('atlantic')('Atlantic image')
  await Promise.resolve()
  loads.get('socal')('SoCal image')
  await Promise.resolve()
  assert.equal(paints, 1)
  assert.equal(landscape.air.painting, 'Atlantic image')
  assert.deepEqual(landscape.atmosphere(1), landscape.atmosphere(50))
  options.region = 'socal'
  landscape.refresh()
  assert.equal(landscape.air.painting, 'SoCal image')
})

test('pinch, drag and cancelled gestures never select a desk; keyboard controls respect blocking', () => {
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 5, top: 10 }),
    setPointerCapture() {},
  })
  const events = []
  let blocked = true
  bindCameraInput(canvas, {
    target: () => ({
      orbit: (...d) => events.push(['orbit', ...d]),
      pan: (...d) => events.push(['pan', ...d]),
    }),
    zoom: (factor) => events.push(['zoom', factor]),
    tap: (...args) => events.push(['tap', ...args]),
    manual() {},
    invalidate() {},
    invite: () => false,
    blocked: () => blocked,
  })
  const finger = (pointerId, clientX) => ({
    pointerId,
    clientX,
    clientY: 20,
    pointerType: 'touch',
    button: 0,
  })
  canvas.onpointerdown(finger(1, 10))
  canvas.onpointerdown(finger(2, 20))
  canvas.onpointermove(finger(2, 30))
  canvas.onpointerup(finger(1, 10))
  canvas.onpointerup(finger(2, 30))
  canvas.onpointerdown(finger(3, 10))
  canvas.onpointermove({ ...finger(3, 16), shiftKey: true })
  canvas.onpointerup(finger(3, 16))
  canvas.onpointerdown(finger(4, 10))
  canvas.onpointercancel(finger(4, 10))
  canvas.onpointerup(finger(4, 10))
  canvas.onpointerdown(finger(5, 10))
  canvas.onpointerup(finger(5, 11))
  const key = () =>
    canvas.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'ArrowUp' }))
  assert.equal(key(), true)
  blocked = false
  assert.equal(key(), false)
  assert.deepEqual(events, [
    ['zoom', 2],
    ['pan', 6, 0],
    ['tap', 6, 10, true],
    ['orbit', 0, 12],
  ])
})
