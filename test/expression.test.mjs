import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from '../public/three.js'
import { createPerson } from '../public/characters.js'
import { deskGreeting, greetingLength } from '../public/gesture-beats.js'
import { seated } from '../public/live-motion.js'

const desk = (time, state = 'working', quiet = false) => seated([0, 0], state, time, 0, false, quiet)

test('a profile visit leads with the eyes and leaves task gestures alone', () => {
  const idle = desk(1)
  const visit = (t) => deskGreeting(idle, t, 0.39, 0.345)
  assert.ok(visit(0.13).eyes > visit(0.13).weight)
  assert.equal(visit(1).yaw, 0.39)
  assert.ok(visit(0.9).pitch > visit(0.6).pitch)
  assert.equal(visit(1.83).eyes, 0)
  assert.equal(visit(greetingLength), undefined)
  assert.equal(visit(undefined), undefined)
  assert.equal(deskGreeting(desk(6, 'waiting'), 1, 1, 0.34), undefined)
  for (const prop of ['wave', 'attention', 'reading', 'stretch', 'talk', 'coffee', 'offer', 'ponder']) {
    assert.equal(deskGreeting({ ...idle, [prop]: 1 }, 1, 1, 0.34), undefined)
  }
  const actor = createPerson()
  const hands = actor.root.children.filter((m) => m.name === 'Hand')
  actor.pose({ ...idle, visitor: visit(1), time: 0.7 })
  assert.ok(hands.every((m) => m.morphTargetInfluences.every((w) => w === 0)))
  const first = hands.map((h) => h.position.clone())
  actor.pose({ ...idle, time: 0.7 })
  assert.ok(hands.some((m) => m.morphTargetInfluences.some((w) => w > 0)))
  assert.deepEqual(
    hands.map((h) => h.position),
    first,
  )
})

test('the gaze, closed lash and speech curve scrub independently and portraits never catch a blink', () => {
  const actor = createPerson(0)
  const lids = actor.root.getObjectByName('Lids')
  const mouth = actor.root.getObjectByName('Smile')
  const values = () => [...lids.morphTargetInfluences, ...mouth.morphTargetInfluences]
  actor.pose({ time: 2.2 })
  assert.equal(lids.morphTargetInfluences[0], 1)
  const shut = values()
  actor.pose({ time: 2.2, still: true, look: 0.5 })
  assert.equal(lids.morphTargetInfluences[0], 0)
  assert.ok(lids.morphTargetInfluences[1] > 0)
  actor.pose({ time: 0.07, talk: 1 })
  assert.ok(mouth.morphTargetInfluences[0] > 0.22)
  assert.ok(lids.morphTargetInfluences[3] > 0)
  actor.pose({ time: 2.2 })
  assert.deepEqual(values(), shut)
  for (const mesh of [lids, mouth]) {
    for (const a of mesh.geometry.morphAttributes.position) assert.ok(a.array.every(Number.isFinite))
  }
})

test('a thinking pause supports the chin without putting a sleeve through the desk', () => {
  assert.equal(desk(6).ponder, 1)
  assert.equal(desk(6, 'working', true).ponder, 0)
  for (const state of ['waiting', 'idle', 'stale', 'end']) assert.equal(desk(6, state).ponder, 0)
  const p = new Vector3()
  for (const look of [0, 1]) {
    const actor = createPerson(look)
    const sleeves = actor.root.children.filter((m) => m.name === 'Sleeve')
    const hand = actor.root.children.filter((m) => m.name === 'Hand')[1]
    const head = actor.root.getObjectByName('Head')
    let last,
      low = Infinity
    for (let i = 0; i <= 90; i++) {
      const time = 5 + i / 30
      const state = desk(time)
      actor.pose({ ...state, time })
      actor.root.updateMatrixWorld(true)
      const elbow = sleeves[1].skeleton.bones[1].position
      if (last) assert.ok(last.distanceTo(elbow) < 0.024)
      last = elbow.clone()
      for (const part of [...sleeves, hand]) {
        for (let j = 0; j < part.geometry.attributes.position.count; j++) {
          part.getVertexPosition(j, p).applyMatrix4(part.matrixWorld)
          if (p.z >= 0.3) low = Math.min(low, p.y)
        }
      }
      if (state.ponder === 1) {
        // The outer right knuckle meets the bottom of the cheek. Bound
        // distance to the contact patch rather than to the skull's centre.
        const cheek = new Vector3(0.055, -0.143, 0.079).applyMatrix4(head.matrixWorld)
        let closest = Infinity
        for (let j = 0; j < hand.geometry.attributes.position.count; j++) {
          hand.getVertexPosition(j, p).applyMatrix4(hand.matrixWorld)
          closest = Math.min(closest, p.distanceTo(cheek))
        }
        assert.ok(closest < 0.022, `gap ${closest}`)
      }
    }
    assert.ok(low >= 0.74, `sleeve at ${low}`)
  }
})
