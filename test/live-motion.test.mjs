import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dimensions, generate, sampleRoles } from '../public/architect.js'
import { clear, dist, floorPlan, passage } from '../public/blocking.js'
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
const child = { id: 'c', type: 'write', parent: 'p', name: 'Maya', seat: 3, at: 1000 }
function harness() {
  const motion = liveMotion()
  const plan = floorPlan(buildOffice('A', {}, [parent, child]).floors[0].plan)
  function frame(t, people, links = [], floor = 0) {
    const poses = people.map((p, i) => seated(plan.seats[i], p?.type, t, i, false, false))
    motion.animate(plan, floor, people, poses, t, links, t * 1000)
    return poses
  }
  return { frame, motion }
}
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
test('waiting preempts arrival, and restoring a room does not replay entries', () => {
  const { frame, motion } = harness()
  frame(0, [undefined])
  frame(0.2, [parent])
  const [waiting] = frame(1, [{ ...parent, type: 'waiting' }])
  assert.equal(waiting.wave, 1)
  assert.equal(waiting.attention, 1)
  assert.equal(waiting.sit, 1)
  assert.equal(frame(2, [undefined], [], 1)[0].departing, undefined)
  motion.reset()
  assert.equal(frame(3, [parent], [], 1)[0].opacity, undefined)
  assert.deepEqual(seated([0, 0], 'write', 6, 0, false, true), seated([0, 0], 'write', 0, 0, false, true))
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
