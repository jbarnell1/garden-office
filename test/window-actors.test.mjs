import test from 'node:test'
import assert from 'node:assert/strict'
import { dressedLook } from '../public/wardrobe.js'
import { Scene, OrthographicCamera } from '../public/three.js'
import { windowActors, windowPose, windowDesk } from '../public/window-actors.js'

test('window gestures follow observed activity and never keep typing offline or animate in quiet mode', () => {
  const sample = (type, time = 1, quiet = false, disconnected = false) =>
    windowPose({ type }, 1, time, quiet, disconnected)
  assert.ok(sample('write').type > 0)
  assert.equal(sample('read').type, 0)
  assert.equal(sample('idle').type, 0)
  const waiting = sample('waiting')
  assert.equal(waiting.wave, 1)
  assert.equal(waiting.type, 0)
  const dependent = windowPose({ type: 'idle', dependency: true }, 1, 0, true)
  assert.equal(dependent.ponder, 1)
  assert.equal(dependent.wave, 0)
  for (const state of ['write', 'idle', 'read', 'waiting']) {
    assert.deepEqual(sample(state, 2, true), sample(state, 48, true))
    const offline = sample(state, 3, false, true)
    assert.equal(offline.still, true)
    assert.equal(offline.type, 0)
    assert.equal(offline.wave, 0)
  }
  for (const state of ['end', 'stale', 'error']) assert.ok(sample(state).still)
})

test('window rigs animate independently and reuse seats, including two workers with the same face', () => {
  const scene = new Scene()
  const cast = windowActors(scene)
  const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 25)
  camera.position.z = 10
  camera.updateMatrixWorld()
  const people = [
    { id: 'a', type: 'write' },
    { id: 'b', type: 'waiting' },
  ]
  const looks = [0, 0]
  const floors = [{ people, plan: { looks } }]
  const bays = people.map((_, index) => {
    const bay = { index, level: 0, seat: index + 1, x: index * 3 - 1.5, y: 0, z: 1, span: 3 }
    return { ...bay, station: windowDesk({ part() {} }, bay) }
  })
  cast.sync(bays, floors)
  const [left, right] = scene.children
  const hand = (root) => root.getObjectByName('Hand').position.clone()
  const origin = left.position.clone()
  cast.draw(floors, camera, 0, false)
  const first = hand(left)
  assert.ok(first.y < hand(right).y - 0.3)
  cast.draw(floors, camera, 3, false)
  assert.notDeepEqual(hand(left), first)
  assert.deepEqual(left.position, origin)
  // The same worker lifts a hand into a new request over several frames.
  const keys = hand(left)
  people[0].type = 'waiting'
  cast.draw(floors, camera, 7, false)
  assert.ok(hand(left).y < keys.y + 0.04)
  cast.draw(floors, camera, 7.16, false)
  const lifting = hand(left).y
  cast.draw(floors, camera, 7.34, false)
  assert.ok(keys.y < lifting && lifting < hand(left).y)
  cast.draw(floors, camera, 8, true)
  const still = hand(right)
  cast.draw(floors, camera, 17, true)
  assert.deepEqual(hand(right), still)
  people[1].type = 'idle'
  cast.draw(floors, camera, 17, true)
  assert.ok(hand(right).y < still.y - 0.3)
  looks[0] = dressedLook(0, 'Rosehip')
  cast.sync(bays, floors)
  assert.ok(scene.children[0] === left, 'changing only knitwear must reuse the seated rig')
  assert.notEqual(left.getObjectByName('Face').geometry, right.getObjectByName('Face').geometry)
  let disposed = 0,
    calls = 0,
    vertices = 0
  right.traverse((part) => {
    if (part.isMesh) {
      calls++
      vertices += part.geometry.attributes.position.count
      part.geometry.addEventListener('dispose', () => disposed++)
    }
  })
  assert.ok(calls <= 11 && vertices <= 7500)
  cast.sync(bays.slice(0, 1), floors)
  assert.equal(disposed, calls)
  assert.equal(scene.children.length, 1)
})
