import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dimensions, generate, sampleRoles } from '../public/architect.js'
import { boardVisit, clear, dist, floorPlan, passage } from '../public/blocking.js'
import { createPerson } from '../public/characters.js'
import { liveMotion, seated } from '../public/live-motion.js'
import { buildOffice, exchange } from '../public/work.js'

test('arriving and departing workers walk clear aisles with continuous steps and settled chairs', () => {
  for (let size = 2; size <= 6; size++) {
    const plan = floorPlan(generate('aisles', 0, sampleRoles.slice(0, size), dimensions('aisles', 0, size)))
    for (let i = 0; i < size; i++)
      for (const enter of [true, false]) {
        const path = passage(plan, i, enter)
        const home = path.sample(enter ? path.duration : 0)
        assert.deepEqual(home.chair, plan.seats[i])
        assert.deepEqual(home.position, plan.seats[i])
        assert.equal(home.sit, 1)
        let previous = path.sample(0)
        let walking = false
        for (let t = 1 / 30; t < path.duration; t += 1 / 30) {
          const pose = path.sample(t)
          const delta = pose.yaw - previous.yaw
          assert.ok(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < 0.48)
          assert.ok(dist(pose.position, previous.position) < 0.046)
          assert.ok(clear(pose.position, previous.position, plan.blocks))
          if (pose.walk > 0.95) walking = true
          previous = pose
        }
        assert.ok(walking)
      }
  }
})

const parent = { id: 'p', type: 'working', name: 'Ben', seat: 1, at: 1000 }
const child = { id: 'c', type: 'write', parent: 'p', teammate: true, name: 'Maya', seat: 3, at: 1000 }
function harness() {
  const motion = liveMotion()
  const plan = floorPlan(buildOffice('A', {}, [parent, child]).floors[0].plan)
  function frame(t, people, links = [], floor = 0, ponder) {
    const poses = people.map((p, i) => seated(plan.seats[i], p?.type, t, i, false, false))
    if (ponder !== undefined) poses[0].ponder = ponder
    motion.animate(plan, floor, people, poses, t, links, t * 1000)
    return poses
  }
  return { frame, motion }
}
test('every generated desk reaches the board and the dock, with no cuts at guard rails or corners', () => {
  for (let size = 2; size <= 6; size++)
    for (const floor of [0, 1]) {
      const plan = floorPlan({
        ...generate('walk', floor, sampleRoles.slice(0, size), dimensions('walk', floor, size)),
        floor,
      })
      for (let i = 0; i < size; i++) {
        const checkIn = boardVisit(plan, i)
        const arrival = passage(plan, i, true, true)
        const departure = passage(plan, i, false, true)
        assert.deepEqual(checkIn.sample(checkIn.duration / 2).position, plan.board[floor])
        assert.deepEqual(transitionPosition(checkIn, 0), plan.seats[i])
        assert.deepEqual(transitionPosition(checkIn, checkIn.duration), plan.seats[i])
        assert.deepEqual(transitionPosition(arrival, 0), plan.lift)
        assert.deepEqual(transitionPosition(departure, departure.duration), plan.lift)
        for (const route of [checkIn, arrival, departure]) {
          let old = route.sample(0)
          for (let t = 1 / 30; t < route.duration; t += 1 / 30) {
            const pose = route.sample(t)
            const angle = pose.yaw - old.yaw
            assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.49)
            assert.ok(dist(old.position, pose.position) < 0.046)
            assert.ok(clear(old.position, pose.position, plan.blocks))
            if (pose.position[0] >= plan.width / 2 + plan.extension && pose.opacity > 0) {
              assert.equal(pose.lift, 1)
              assert.ok(Math.abs(pose.position[1] - plan.lift[1]) < 0.45)
            }
            old = pose
          }
        }
      }
    }
  function transitionPosition(path, time) {
    const sample = path.sample(time)
    assert.ok(sample.sit === 0 || sample.sit === 1)
    return sample.position
  }
})

test('an accepted check-in moves just its worker, never taking over a live request or a different desk', () => {
  const { motion, frame } = harness()
  assert.equal(motion.visitBoard('p'), false)
  const people = [parent, child]
  const [home, peer] = frame(0, people)
  assert.equal(motion.visitBoard('unknown'), false)
  assert.equal(motion.visitBoard('p'), true)
  assert.equal(motion.visitBoard('c'), false)
  const [walk, other] = frame(3, people)
  assert.ok(walk.walk > 0.95)
  assert.deepEqual(other.position, peer.position)
  const waiting = [{ ...parent, type: 'waiting', at: 3000 }, child]
  const interrupted = frame(3.02, waiting)[0]
  assert.equal(interrupted.attention, 1)
  assert.ok(dist(interrupted.position, walk.position) < 0.03)
  assert.deepEqual(frame(35, waiting)[0].position, home.position)
  assert.equal(motion.visitBoard('p'), false)
  frame(36, people)
  assert.equal(motion.visitBoard('p'), true)
  assert.deepEqual(frame(39, [child, parent])[0].position, home.position)
  motion.reset()
  assert.equal(motion.visitBoard('p'), false)
})

test('invitees use the dock in both directions and can turn back mid-aisle without popping home', () => {
  for (const interrupted of [true, false]) {
    const { frame } = harness()
    const empty = [undefined]
    const person = [{ ...parent, invited: true }]
    const [home] = frame(0, empty)
    const start = frame(1, person)[0]
    assert.equal(start.opacity, 0)
    assert.ok(dist(home.position, start.position) > 3)
    const entering = frame(1.75, person)[0]
    assert.deepEqual(entering.position, start.position)
    assert.equal(entering.lift, 1)
    const when = interrupted ? 4 : 20
    const before = frame(when - 0.01, person)[0]
    const leaving = frame(when, empty)[0]
    assert.ok(leaving.departing)
    assert.ok(dist(before.position, leaving.position) < 0.025)
    let docked = false
    for (let t = when; t < when + 20; t += 0.05) {
      const pose = frame(t, empty)[0]
      if (!pose.departing) break
      if (pose.lift === 1 && dist(pose.position, start.position) < 0.01) docked = true
    }
    assert.ok(docked)
    assert.equal(frame(when + 24, empty)[0].departing, undefined)
  }
})

test('an accepted check-in follows the entrance, and a Send home at the board goes directly to the lift', () => {
  const { frame, motion } = harness()
  const person = [{ ...parent, invited: true }]
  const empty = [undefined]
  frame(0, empty)
  const lift = frame(1, person)[0].position
  frame(2, person)
  assert.equal(motion.visitBoard('p'), true)
  assert.equal(motion.visitBoard('p'), false)
  let t = 2,
    report
  for (; t < 35; t += 0.05) {
    const pose = frame(t, person)[0]
    if (pose.offer > 0.65 && pose.sit === 0) {
      report = pose
      break
    }
  }
  assert.ok(report)
  const before = frame(t + 0.01, empty)[0]
  assert.deepEqual(before.position, report.position)
  assert.equal(before.departing, true)
  let docked = false
  for (let age = 0; age < 16; age += 0.05) {
    const pose = frame(t + 0.01 + age, empty)[0]
    if (!pose.departing) break
    assert.equal(pose.sit, 0)
    if (pose.lift === 1 && dist(pose.position, lift) < 0.01) docked = true
  }
  assert.ok(docked)
})

test('open seats release immediately while only the departing body walks out', () => {
  const office = buildOffice('A', {}, [parent, child])
  const after = buildOffice('A', office.settings, [parent, { ...child, type: 'end' }])
  assert.equal(after.occupied.has(3), false)
  assert.deepEqual(after.floors[0].plan.stations, office.floors[0].plan.stations)
  const { frame } = harness()
  const full = office.floors[0].people
  const free = after.floors[0].people
  frame(0, free)
  assert.equal(frame(1, full)[2].opacity, 0)
  assert.ok(frame(2, full)[2].walk > 0.9)
  assert.equal(frame(5, full)[2].sit, 1)
  assert.equal(frame(6, free)[2].departing, true)
  assert.ok(frame(8.4, free)[2].walk > 0.9)
  assert.equal(frame(10, free)[2].departing, undefined)
})
test('a child that finishes between polls receives a nod, never stolen by a new occupant', () => {
  const { frame } = harness()
  const office = buildOffice('A', {}, [parent])
  const receipt = exchange(office, { from: child.id, to: parent.id, finishedBetweenPolls: child.name }, 1000)
  const people = [parent]
  assert.ok(frame(2.32, people, [receipt])[0].nod > 0.8)
  assert.equal(frame(2.32, [child], [receipt])[0].nod, undefined)
  assert.equal(frame(12, people, [receipt])[0].nod, undefined)
})
test('a pending return rests without typing or asking the user and has a stable reduced-motion pose', () => {
  const pose = (state, t, quiet = false) => seated([0, 0], state, t, 0, false, quiet)
  for (let time = 0; time < 40; time += 0.25) {
    const pending = pose('dependency', time)
    assert.equal(pending.attention + pending.wave + pending.type + pending.stretch, 0)
    assert.deepEqual(pose('dependency', time, true), pose('dependency', 0, true))
  }
  assert.equal(pose('dependency', 4).ponder, 1)
  assert.notEqual(pose('dependency', 12).swivel, pose('dependency', 4).swivel)
  assert.notEqual(pose('idle', 24).look, pose('idle', 0).look)
  assert.equal(pose('idle', 24, true).look, 0)
  assert.equal(pose('waiting', 0).attention, 1)
  assert.equal(pose('working', 0).type, 1)
})

test('waiting signals immediately while the worker finishes arriving and raises a hand', () => {
  const { frame, motion } = harness()
  frame(0, [undefined])
  frame(0.2, [parent])
  const request = [{ ...parent, type: 'waiting' }]
  const [waiting] = frame(1, request)
  assert.equal(waiting.attention, 1)
  assert.equal(waiting.sit, 0)
  assert.ok(waiting.walk > 0)
  const middle = frame(1.12, request)[0]
  assert.ok(middle.wave > 0 && middle.wave < 1)
  assert.equal(frame(1.34, request)[0].wave, 1)
  assert.equal(frame(4, request)[0].sit, 1)
  assert.equal(frame(5, [undefined], [], 1)[0].departing, undefined)
  motion.reset()
  assert.equal(frame(6, [parent], [], 1)[0].opacity, undefined)
  assert.deepEqual(seated([0, 0], 'write', 6, 0, false, true), seated([0, 0], 'write', 0, 0, false, true))
})

test('an interruption mid-stride or at the 2.4 s poll never snaps the body or chair home', () => {
  for (const age of [0.8, 2.4]) {
    for (const ending of [true, false]) {
      const { frame } = harness()
      const next = [ending ? undefined : { ...parent, type: 'waiting', at: age * 1000 }]
      const [home] = frame(0, [undefined])
      frame(0, [parent])
      const [before] = frame(age - 1 / 60, [parent])
      const [after] = frame(age, next)
      assert.ok(dist(before.position, after.position) < 0.04)
      assert.ok(dist(before.chair, after.chair) < 0.04)
      assert.ok(Math.abs(before.sit - after.sit) < 0.04)
      if (ending) {
        assert.ok(after.departing)
        const [fade] = frame(age + 0.2, next)
        assert.ok(fade.opacity > 0 && fade.opacity < after.opacity)
        assert.deepEqual(fade.position, after.position)
        const [empty] = frame(age + 0.5, next)
        assert.equal(empty.departing, undefined)
        assert.deepEqual(empty.chair, home.chair)
      } else {
        assert.equal(after.attention, 1)
        assert.equal(frame(age + 0.34, next)[0].wave, 1)
      }
    }
  }
})

test('a new occupant never inherits a fading arrival, a raised hand or a gesture blend', () => {
  const { frame } = harness()
  frame(0, [undefined])
  frame(0, [parent])
  frame(1, [{ ...parent, type: 'waiting' }])
  frame(1.3, [{ ...parent, type: 'waiting' }])
  assert.ok(frame(1.4, [undefined])[0].departing)
  const [replacement] = frame(1.5, [{ ...child, type: 'waiting', at: 1500 }])
  assert.equal(replacement.opacity, undefined)
  assert.equal(replacement.sit, 1)
  assert.equal(replacement.wave, 1)
  const [other] = frame(1.6, [parent])
  assert.equal(other.wave, 0)
  assert.equal(other.type, 1)
})

test('seated changes and departures keep both wrists continuous before IK', () => {
  const actor = createPerson(0)
  const hands = actor.root.children.filter((node) => node.name === 'Hand')
  for (const [from, to] of [
    ['working', 'read'],
    ['working', 'waiting'],
    ['waiting', 'working'],
    ['working', undefined],
    ['idle', 'waiting'],
    ['idle', undefined],
  ]) {
    const { frame } = harness()
    const start = from === 'idle' ? 6.5 : 1
    let previous
    for (let i = -1; i <= 35; i++) {
      const type = i < 0 ? from : to
      const time = start + i / 60
      const [pose] = frame(time, [type && { ...parent, type, at: start * 1000 }])
      actor.pose({ ...pose, time })
      for (const [side, hand] of hands.entries())
        if (previous) assert.ok(hand.position.distanceTo(previous[side]) < 0.09, from + ' → ' + to)
      previous = hands.map((hand) => hand.position.clone())
      if (i === 0 && to === 'waiting') assert.equal(pose.attention, 1)
      if (i === 35 && to === 'waiting') assert.equal(pose.wave, 1)
    }
  }
})

test('a request interrupts a receipt without snapping the swivel chair or hiding attention', () => {
  const { frame } = harness()
  const links = [{ from: parent.id, to: child.id, received: 1000, expires: 10500 }]
  const [turn] = frame(1.9, [parent, child], links)
  const ask = [{ ...parent, type: 'waiting', at: 1910 }, child]
  const [request] = frame(1.91, ask, links)
  assert.ok(turn.swivel)
  assert.equal(request.attention, 1)
  assert.equal(request.glint, undefined)
  assert.equal(request.swivel, turn.swivel)
  assert.equal(request.yaw, turn.yaw)
  assert.equal(frame(2.25, ask, links)[0].swivel, 0)
})

test('ponder blends on state changes and yields to tracks and receipts', () => {
  const { frame } = harness()
  const reading = [{ ...parent, type: 'read' }]
  frame(1, [parent])
  frame(1.1, reading, [], 0, 1)
  const middle = frame(1.22, reading, [], 0, 1)[0].ponder
  assert.ok(middle > 0 && middle < 1)
  const event = { from: parent.id, to: child.id, received: 1000, expires: 10500 }
  assert.equal(frame(1.7, reading, [event], 0, 1)[0].ponder, 0)
  frame(2, [undefined])
  assert.equal(frame(2.2, reading, [], 0, 1)[0].ponder, 0)
})
test('fade material stays local to the actor and reverts before lift or desk reuse', () => {
  const first = createPerson(0)
  const second = createPerson(1)
  const knit = (actor) => actor.root.getObjectByName('Knit pullover').material
  first.pose({ opacity: 0.3 })
  assert.equal(knit(first).opacity, 0.3)
  assert.equal(knit(second).opacity, 1)
  first.pose()
  assert.equal(knit(first), knit(second))
  assert.deepEqual(floorPlan({ looks: [5, 1] }).looks, [5, 1])
})
