import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Vector3 } from '../public/three.js'
import { officeCats, officeCat } from '../public/contracts-cat.js'
import { catHome } from '../public/cat-home.js'
import { catTrip } from '../public/cat-trip.js'
import { sleepingCat } from '../public/marmalade.js'
import { perch } from '../public/cat-sites.js'
import { displayPrefs } from '../public/display.js'
import { displayControls } from '../public/display-controls.js'
import { printOptions, printSet } from '../public/portrait-print.js'

test('the display preference accepts only the fixed cats, with Marmalade as the original', () => {
  for (const cat of [undefined, '', null, 1, ['juniper'], 'constructor', '__proto__', '../poppy']) {
    assert.deepEqual(displayPrefs({ cat }), {})
    assert.equal(officeCat(cat).name, 'Marmalade')
  }
  assert.equal(officeCats.length, 4)
  for (const { id, name, coat } of officeCats) {
    assert.deepEqual(displayPrefs({ cat: id }), { cat: id })
    assert.ok(displayControls({ cat: id }, {}).includes('value="' + id + '" selected>' + name + ' · ' + coat))
    const print = printSet(printOptions(0, { pose: 'cat', cat: id }))
    try {
      assert.ok(print.scene.getObjectByName(name))
    } finally {
      print.dispose()
    }
  }
})

test('switching coats preserves an outing and the picking group, replacing only the cat', () => {
  const room = catHome(new Group())
  const { cat, dishes, tree } = room
  const coats = [],
    faces = []
  let changes = 0
  const release = (old) => {
    assert.equal(old, cat)
    assert.equal(old.children.length, 2)
    changes++
  }
  room.invite(0, false)
  const point = catTrip(6.5)
  for (const { id, name } of officeCats) {
    room.setCat(id, release)
    room.update(6.5)
    const [sleeping, walking] = cat.children
    assert.equal(sleeping.visible, false)
    assert.equal(sleeping.name, name)
    assert.equal(walking.visible, true)
    assert.ok(walking.position.distanceTo(point) < 1e-8)
    const mesh = walking.getObjectByName(name + ' · coat')
    const resting = sleeping.children[0].geometry.attributes.color.array
    const fur = mesh.geometry.attributes.color.array
    assert.deepEqual(fur.subarray(0, resting.length), resting)
    assert.ok(fur.every(Number.isFinite))
    assert.equal(room.cat, cat)
    assert.equal(room.tree, tree)
    assert.equal(room.dishes, dishes)
    const face = walking.children[1].geometry.attributes.color.array
    assert.deepEqual(face, sleeping.children[2].geometry.attributes.color.array)
    for (const prior of coats) assert.notDeepEqual(prior, fur)
    for (const prior of faces) assert.notDeepEqual(prior, face)
    coats.push(fur)
    faces.push(face)
    room.setCat(id, release)
    assert.equal(cat.children[1], walking)
  }
  assert.equal(changes, 3)
  room.update(22)
  assert.ok(cat.children[0].visible)
  assert.equal(cat.children[0].position.y, perch.y)
  room.update(23, 0, true)
  assert.equal(room.away(), false)
})

test('a listening ear leads the gaze, followed by a slow blink, without lifting the toes', () => {
  const { root, muzzle, update } = sleepingCat('juniper')
  const [ear, , eyes] = muzzle.children
  const chin = muzzle.position.y
  const pose = (time, quiet = false) => {
    update(time, 0, quiet)
    return [muzzle.position.y, muzzle.rotation.y, ear.rotation.z, eyes.morphTargetInfluences[0]]
  }
  const rest = pose(0)
  const cue = pose(34.19)
  assert.ok(cue[2] > rest[2] + 0.2 && cue[0] < chin + 0.01)
  const left = pose(35.56)
  const right = pose(36.57)
  assert.ok(left[0] > chin + 0.06 && right[1] > left[1] + 0.45)
  assert.equal(right[3], 1)
  assert.equal(pose(37.2)[3], 0)
  assert.deepEqual(pose(35.56), left)
  assert.deepEqual(pose(35.56, true), rest)
  assert.ok(root.morphTargetInfluences.every((weight) => weight === 0))
})

test('contact shadows follow the turning feet onto the perch then settle under the folded paws', () => {
  const room = catHome(new Group())
  const spots = []
  room.shadeWith(() => {
    const spot = { position: new Vector3(), rotation: {}, material: {} }
    spots.push(spot)
    return spot
  })
  const paws = spots.slice(-4)
  room.update(18.4, 0, false, 0, 0, 0, { clip: 18.4 })
  assert.ok(paws.every((spot) => spot.visible && spot.position.y > perch.y))
  assert.ok(paws.some((spot) => spot.material.opacity > 0.5))
  const raised = paws[0].position.clone()
  room.update(22, 0, false, 0, 0, 0, { clip: 22 })
  assert.ok(paws.every((spot) => spot.visible && spot.position.y > perch.y))
  assert.ok(raised.distanceTo(paws[0].position) > 0.02)
  assert.ok(paws.every((spot) => Math.hypot(spot.position.x - perch.x, spot.position.z - perch.z) < 0.26))
})
