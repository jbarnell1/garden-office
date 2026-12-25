import test from 'node:test'
import assert from 'node:assert/strict'
import { aboard, buttonAhead, buttons, callers, liftCall } from '../public/walk-lift.js'
import { liftRide } from '../public/walk-ride.js'
import { walkGaze } from '../public/walk-gaze.js'
import { repeated } from '../public/walk-list.js'
import { deskGreeting } from '../public/gesture-beats.js'

const lift = [6.9, 0.41]

test('the button someone looks at is the one they press, from anywhere in the car', () => {
  for (const [dx, dz] of [[0, 0], [-0.35, 0.4], [0.4, 0.45], [0.3, -0.2]])
    for (const b of buttons) {
      const eye = { x: lift[0] + dx, y: 1.62, z: lift[1] + dz }
      const to = [lift[0] + b.x - eye.x, b.y - eye.y, lift[1] + b.z - eye.z], far = Math.hypot(...to)
      const way = to.map((n) => n / far)
      assert.equal(buttonAhead(lift, eye, way), b.id)
      assert.equal(buttonAhead(lift, eye, [way[0], way[1], -way[2]]), undefined)
      assert.equal(buttonAhead(lift, eye, [way[0] + 0.9, way[1], way[2]]), undefined)
    }
  assert.ok(aboard(lift, { x: 6.9, z: 0.41 }))
  assert.ok(!aboard(lift, { x: lift[0] - 1.3, z: 0.41 }))
})

test('presses add up, can be taken back, and leave once', () => {
  const call = liftCall()
  assert.equal(call.press(-1, 0, 4), false)
  assert.equal(call.goal, undefined)
  call.press(1, 0, 4)
  assert.equal(call.step(0.5), undefined)
  call.press(1, 0, 4)
  assert.equal(call.step(0.5), undefined, 'each press starts the wait again')
  assert.equal(call.goal, 2)
  assert.equal(call.step(0.5), 2)
  assert.equal(call.step(5), undefined)
  call.press(1, 2, 4)
  assert.equal(call.press(1, 2, 4), false, 'no floor above the top')
  call.press(-1, 2, 4)
  assert.equal(call.goal, undefined)
  assert.equal(call.step(5), undefined)
  assert.deepEqual(callers([{ level: 3 }, { level: 1 }], 1), { up: true, down: false })
})

test('someone already in the car stays where they stand, and nobody is walked out', () => {
  const ride = liftRide({ from: 1, to: 0, start: { x: 7.1, z: 0.2 }, dock: lift, aboard: true })
  assert.equal(ride.phase, 'shutting')
  for (let i = 0; i < 900 && !ride.done; i++) {
    ride.step(1 / 60)
    const { x, z, car, level, doors } = ride.pose()
    assert.ok(Math.abs(x - car - 0.2) < 1e-9 && Math.abs(z - 0.2) < 1e-9)
    if (level > 0 && level < 1) assert.equal(doors, 1)
    if (ride.phase === 'changing') ride.ready([7.4, 0.41], [6.1, 0.41])
  }
  assert.ok(ride.done)
  assert.equal(ride.phase, 'opening')
  assert.equal(ride.pose().doors, 0)
})

test('the view sees a walker off and rests, and turns back only if they stop close by', () => {
  const gaze = walkGaze()
  assert.equal(gaze.follow(false, 1, 0.1, true), 1)
  let last = 1, total = 0
  for (let t = 0; t < 1.2; t += 0.1) {
    const close = gaze.follow(true, 1 + t, 0.1, true)
    assert.ok(close <= last)
    total += close
    last = close
  }
  assert.equal(last, 0)
  assert.ok(total > 2)
  assert.equal(gaze.follow(false, 6, 0.1, true), 0, 'too far to face')
  assert.equal(gaze.follow(false, 2, 0.1, true), 1)
  gaze.start()
  assert.deepEqual([1, 2, 3].map(() => gaze.follow(true, 1, 0.1, false)), [1, 0, 0], 'less motion looks once')
})

test('someone walking glances to the side, and never turns right round', () => {
  const walker = { walk: 1, sit: 0, yaw: 3 }
  const beside = deskGreeting(walker, 1, 3.5, 0.1)
  assert.ok(beside.weight > 0.5 && beside.yaw > 0)
  assert.ok(deskGreeting(walker, 1, -2.8, 0.1).yaw > 0, 'the short way round')
  assert.equal(deskGreeting(walker, 1, 3 + Math.PI, 0.1), undefined)
  assert.equal(deskGreeting({ ...walker, walk: 0 }, 1, 3.5, 0.1), undefined, 'getting up is left alone')
})

test('the list drops a word everyone shares, and never hides trouble or a request', () => {
  const at = (detail, extra) => ({ detail, usual: true, ...extra })
  assert.equal(repeated([at('Working'), at('Working'), { detail: 'Needs you', usual: false, ask: true }]), 'Working')
  assert.equal(repeated([at('Working'), at('Testing')]), undefined)
  assert.equal(repeated([at('Working')]), undefined)
  assert.equal(repeated([at('Hit a problem', { usual: false }), at('Hit a problem', { usual: false })]), undefined)
})
