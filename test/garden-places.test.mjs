import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../public/three.js'
import { outdoors } from '../public/garden.js'
import { floorPlan } from '../public/blocking.js'
import { walkPoint } from '../public/garden-walk.js'
import { floorRise } from '../public/hillside.js'

function garden(level = 0, notice) {
  const plan = floorPlan()
  const { scene, update } = outdoors(plan, 'Spring', 'cascadia')
  const view = { camera: new T.PerspectiveCamera(), renderer: undefined, level, notice }
  update(0, 0, true, 720, 0, 0, true, view, {})
  return { places: scene.userData.places, d: plan.depth / 2, flag: scene.getObjectByName('Letter flag') }
}
const down = (x, y, z) => new T.Ray(new T.Vector3(x, y + 6, z), new T.Vector3(0, -1, 0))

test('the path, letterbox and sign answer where they stand, on any floor', () => {
  for (const level of [0, 1]) {
    const { places, d } = garden(level)
    const rise = floorRise(level)
    const step = walkPoint(d, 1.92),
      post = walkPoint(d, 1.51, 1.06)
    assert.equal(places.pick(down(step.x, step.y - rise, step.z)).action, 'campus')
    assert.equal(places.pick(down(post.x, post.y - rise, post.z)).action, 'letterbox')
    assert.equal(places.pick(down(0.62, step.y - rise, d + 2.5)).action, 'sign')
    assert.equal(places.pick(down(6, 0, d + 6)), undefined)
  }
})

test('a lantern hangs by the sign only while a pull request is followed', () => {
  for (const level of [0, 1]) {
    const rise = floorRise(level)
    const quiet = garden(level)
    const { x, y, z } = quiet.places.where('review')
    // It says where it is in the room, however many storeys up that room is.
    assert.ok(Math.abs(garden(0).places.where('review').y - rise - y) < 1e-6)
    const seen = (places) => places.pick(down(x, y, z))?.action
    assert.notEqual(seen(quiet.places), 'review')
    const { places } = garden(level, { review: { tone: 'busy' } })
    assert.equal(seen(places), 'review')
    // The sign still answers for itself.
    const sign = places.where('sign')
    assert.equal(places.pick(down(sign.x - 0.4, sign.y, sign.z)).action, 'sign')
  }
})

test('a kite flies only while a cloud session is saved', () => {
  for (const level of [0, 1]) {
    const quiet = garden(level)
    const { x, y, z } = quiet.places.where('cloud')
    const seen = (places) => places.pick(down(x, y, z))?.action
    assert.notEqual(seen(quiet.places), 'cloud')
    const { places } = garden(level, { cloud: 2 })
    assert.equal(seen(places), 'cloud')
    assert.equal(places.pick(down(...Object.values(places.where('letterbox')))).action, 'letterbox')
  }
})

test('the letterbox flag is up only while someone is waiting', () => {
  assert.ok(garden(0, { mail: false }).flag.rotation.x < -1.4)
  assert.equal(Math.abs(garden(0, { mail: true }).flag.rotation.x), 0)
})
