import test from 'node:test'
import assert from 'node:assert/strict'
import { choreography, rideSeconds } from '../public/architect.js'
import { floorPlan, turn } from '../public/blocking.js'
import { buildOffice } from '../public/work.js'
import { ridePose } from '../public/ride.js'

test('a visit has two monotone rides, with the passenger at the dock during every blend', () => {
  const plans = buildOffice('canopy').floors.map((f) => floorPlan(f.plan))
  for (const sign of [1, -1]) {
    const [a, b] = sign === 1 ? plans : [...plans].reverse()
    const visitor = b.seats.length
    const departure = choreography(a, 'lift', 0, 1)
    const visit = choreography(b, 'brief', visitor, 0)
    const home = choreography(a, 'returnLift', 0, 1)
    for (const [plan, clip, direction, next] of [
      [a, departure, sign, visit],
      [b, visit, -sign, home],
    ]) {
      const start = clip.duration - rideSeconds
      const id = clip.ids[0]
      let prev = ridePose(0, direction),
        yaw = clip.sample(start).actors[id].yaw
      for (let i = 0; i <= 120; i++) {
        const frame = clip.sample(start + (rideSeconds * i) / 120)
        const pose = ridePose(frame.ride, direction)
        const actor = frame.actors[id]
        assert.deepEqual(actor.position, plan.lift)
        assert.equal(actor.sit, 0)
        assert.ok(Math.abs(turn(yaw, actor.yaw, 1) - yaw) < 0.09)
        assert.ok(direction * (pose.from - prev.from) <= 0 && direction * (pose.to - prev.to) <= 0)
        assert.ok(Math.abs(pose.to - pose.from - 3.48 * direction) < 1e-7)
        assert.ok(pose.incoming >= prev.incoming && pose.outgoing <= prev.outgoing)
        assert.ok(pose.outgoing + pose.incoming >= 0.99)
        assert.equal(pose.base, direction > 0 ? pose.to : pose.from)
        assert.equal(pose.coverage, direction > 0 ? pose.incoming : pose.outgoing)
        prev = pose
        yaw = actor.yaw
      }
      assert.equal(prev.incoming, 1)
      assert.equal(prev.outgoing, 0)
      assert.ok(Math.abs(prev.to) < 1e-6)
      const dock = next.sample(0).actors[next.ids[0]]
      assert.deepEqual(dock.position, next === home ? a.lift : b.lift)
      assert.ok(Math.abs(turn(yaw, dock.yaw, 1) - yaw) < 1e-6)
      assert.equal(next.sample(0).ride, 0)
    }
    assert.deepEqual(home.sample(home.duration).actors[0].position, a.seats[0])
    assert.equal(home.sample(home.duration).actors[0].sit, 1)
    assert.equal(home.sample(home.duration).ride, 0)
  }
})
