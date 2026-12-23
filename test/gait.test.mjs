import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from '../public/three.js'
import { createPerson } from '../public/characters.js'
import { floorPlan, sequence } from '../public/blocking.js'

const pi = Math.PI
const world = (object) => object.getWorldPosition(new Vector3())
const pair = (actor, name) => actor.root.children.filter((node) => node.name === name)

function apply(actor, pose) {
  actor.pose(pose)
  actor.root.updateMatrixWorld(true)
}

test('an idle weight shift frees the opposite heel without sliding either toe', () => {
  for (const miniature of [false, true]) {
    const actor = createPerson(0, { miniature })
    const shoes = pair(actor, 'Shoe')
    const toe = (foot) => new Vector3(0, -0.086, 0.159).applyMatrix4(foot.matrixWorld)
    const hips = actor.root.getObjectByName('Pelvis')
    for (const sit of [0, 1]) {
      apply(actor, { sit, time: 0 })
      const planted = shoes.map(toe)
      const height = hips.position.y
      for (const [time, lifted] of [
        [4, 0],
        [17, 1],
        [4, 0],
      ]) {
        apply(actor, { sit, time })
        assert.ok(hips.position.x * (lifted ? -1 : 1) > 0.01)
        if (sit) assert.equal(hips.position.y, height)
        assert.ok(shoes[lifted].rotation.x > 0.09)
        assert.equal(shoes[1 - lifted].rotation.x, 0)
        shoes.forEach((shoe, i) => assert.ok(toe(shoe).distanceTo(planted[i]) < 1e-6))
      }
      for (const gesture of [{ still: true }, { type: 1 }, { attention: 1 }, { reading: 1 }]) {
        apply(actor, { sit, time: 4, ...gesture })
        assert.ok(shoes.every((foot) => foot.rotation.x === 0))
      }
    }
  }
})

test('the feet plant and the head comes forward before the hips leave the chair', () => {
  const actor = createPerson(0)
  const story = sequence(floorPlan(), 'visit')
  const sample = (time) => {
    const frame = story.sample(time).actors[0]
    actor.root.position.set(frame.position[0], 0, frame.position[1])
    actor.root.rotation.y = frame.yaw
    apply(actor, frame)
    return pair(actor, 'Shoe').map(world)
  }
  const planted = sample(1.23)
  const head = world(actor.root.getObjectByName('Head'))
  assert.ok(head.z > Math.max(...planted.map((p) => p.z)))
  assert.ok(world(actor.root.getObjectByName('Pelvis')).y < 0.566)
  for (let i = 0; i <= 46; i++) {
    sample(1.25 + i / 60).forEach((foot, j) => {
      assert.ok(foot.distanceTo(planted[j]) < 0.001)
    })
  }
})

test('weight moves ahead of the planted feet before the first step', () => {
  const actor = createPerson(0)
  const story = sequence(floorPlan(), 'visit')
  const first = story.sample(2.45).actors[0]
  assert.equal(first.walk, 0)
  apply(actor, first)
  assert.ok(world(actor.root.getObjectByName('Head')).z > 0.07)
  for (const foot of pair(actor, 'Shoe')) {
    assert.ok(Math.abs(foot.position.z) <= 0.031)
    assert.ok(Math.abs(foot.position.y - 0.086) < 1e-6)
  }
  const push = story.sample(2.63).actors[0]
  apply(actor, push)
  const [free, support] = pair(actor, 'Shoe')
  assert.ok(free.position.y > 0.1)
  assert.ok(Math.abs(support.position.y - 0.086) < 1e-6)
  assert.ok(world(actor.root.getObjectByName('Head')).z > free.position.z)
})

test('heel strike, double support, toe off and counter-swing follow each other', () => {
  const actor = createPerson(1)
  const [back, front] = pair(actor, 'Shoe')
  const [forwardHand, trailingHand] = pair(actor, 'Hand')
  const at = (step) => apply(actor, { walk: 1, stride: step * pi })
  at(0)
  assert.ok(front.rotation.x < -0.15)
  assert.ok(back.rotation.x > 0.25)
  assert.ok(forwardHand.position.z > trailingHand.position.z + 0.25)
  assert.ok(world(actor.root.getObjectByName('Head')).z > 0.11)
  at(0.15)
  assert.ok(back.rotation.x > 0.55)
  const low = actor.root.getObjectByName('Pelvis').position.y
  at(0.5)
  assert.ok(actor.root.getObjectByName('Pelvis').position.y > low + 0.02)
  assert.equal(front.rotation.x, 0)
  assert.ok(back.position.y > 0.12)
  at(1)
  assert.ok(forwardHand.position.z < trailingHand.position.z - 0.25)
})

test('actual sole vertices stay on the floor throughout stance, without penetration', () => {
  const actor = createPerson(0)
  const [left, right] = pair(actor, 'Shoe')
  const point = new Vector3()
  for (let i = 0; i < 120; ++i) {
    apply(actor, { walk: 1, stride: (i * pi) / 60 })
    for (const foot of [left, right]) {
      const vertices = foot.geometry.attributes.position
      let height = Infinity
      for (let j = 0; j < vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(foot.matrixWorld)
        height = Math.min(height, point.y)
      }
      assert.ok(height >= -1e-5)
      const phase = (i / 60 + (foot === left ? 1 : 0)) % 2
      if (phase <= 1.16) assert.ok(height < 1e-5)
    }
  }
})

test('ground contacts stay in place through bends and reverse trips', () => {
  for (const kind of ['coffee', 'visit', 'board', 'review']) {
    const story = sequence(floorPlan(), kind)
    const contacts = new Map()
    let samples = 0
    for (let t = 0; t < story.duration; t += 1 / 60) {
      story.sample(t).actors.forEach((a, i) => {
        a.feet?.forEach((foot, j) => {
          const key = 2 * i + j
          const x = a.position[0] + Math.cos(a.yaw) * foot.x + Math.sin(a.yaw) * foot.z
          const z = a.position[1] - Math.sin(a.yaw) * foot.x + Math.cos(a.yaw) * foot.z
          const grounded = foot.lift === 0 && a.walk === 1
          const last = contacts.get(key)
          if (last?.grounded && grounded) {
            assert.ok(Math.hypot(x - last.x, z - last.z) < 1e-6, kind)
            samples++
          }
          contacts.set(key, { grounded, x, z })
        })
      })
    }
    assert.ok(samples > 60)
  }
})
