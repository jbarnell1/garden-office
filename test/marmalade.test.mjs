import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3 } from '../public/three.js'
import { sleepingCat } from '../public/marmalade.js'
import { readingNook } from '../public/nook.js'

function onCushion(root, paws) {
  assert.deepEqual(root.position, paws)
  const { min, max } = new Box3().setFromObject(root, true)
  assert.ok(min.x > 0 && max.x < 0.76)
  assert.ok(min.y > 0.45 && min.y < 0.48 && max.y < 0.85)
  assert.ok(min.z > -0.11 && max.z < 0.395)
}

test('Marmalade stirs for a reader, rewinds cleanly and stays asleep in quiet mode', () => {
  const { root, update } = sleepingCat()
  function pose(...args) {
    update(...args)
    root.updateMatrixWorld(true)
    const matrices = []
    root.traverse((o) => matrices.push(...o.matrixWorld.elements))
    return matrices
  }
  const rest = pose(0)
  const flick = pose(5.7)
  assert.notDeepEqual(flick, rest)
  assert.notDeepEqual(pose(5.7, 1), flick)
  assert.deepEqual(pose(5.7, 1, true), rest)
  assert.deepEqual(pose(5.7), flick)
})

test('the tabby stays on the cushion with fixed paws and shared, finite geometry', () => {
  const { root, update } = sleepingCat()
  const paws = root.position.clone()
  const meshes = new Map()
  let vertices = 0
  root.traverse((o) => {
    if (!o.isMesh) return
    meshes.set(o, o.geometry)
    const { position, normal, color } = o.geometry.attributes
    for (const a of [position, normal, color]) assert.ok(a.array.every(Number.isFinite))
    vertices += position.count
  })
  assert.ok(vertices > 0 && vertices < 20000)
  for (const time of [0, 1, 5.7, 6.02, 8, 12.5, 17]) {
    for (const reader of [0, 0.5, 1]) {
      update(time, reader)
      onCushion(root, paws)
      for (const [mesh, geometry] of meshes) assert.equal(mesh.geometry, geometry)
    }
  }
})

function poseOf(cat) {
  const pose = []
  cat.updateMatrixWorld()
  cat.traverse((part) => pose.push(...part.matrix.elements))
  return pose
}

test('a single tap wakes the ear, then the cheek and tail even with a paused story', () => {
  const { cat, root, update, pet } = readingNook({ nook: [-3, -4], floor: 0 })
  assert.equal(root.getObjectByName('Marmalade'), cat)
  const [, tail, head] = cat.children
  const ear = head.children[1]
  const tick = (now) => update(5.7, 0, false, 0, 0, now)
  assert.equal(tick(10), false)
  const rest = poseOf(cat)
  const down = head.position.y,
    curled = tail.rotation.x,
    asleep = ear.rotation.z
  assert.equal(pet(10), true)
  assert.equal(tick(10.19), true)
  assert.ok(ear.rotation.z < asleep - 0.3)
  assert.equal(tail.rotation.x, curled)
  assert.equal(pet(10.36), false)
  tick(10.83)
  assert.ok(head.position.y > down + 0.07)
  tick(11.2)
  assert.ok(tail.rotation.x < curled - 0.28)
  assert.equal(tick(12.35), false)
  assert.deepEqual(poseOf(cat), rest)
  assert.equal(pet(12.5), false)
  assert.equal(pet(13.5), true)
})

test('quiet mode cancels a stroke with no delayed response, and taps never replay on rewind', () => {
  const { root, pet, update } = sleepingCat()
  const rest = poseOf(root)
  assert.equal(pet(0, true), false)
  assert.equal(pet(1), true)
  assert.equal(update(0, 0, false, 0, 0, 1.85), true)
  assert.notDeepEqual(poseOf(root), rest)
  assert.equal(update(2, 1, true, 1, 1, 1.9), false)
  assert.deepEqual(poseOf(root), rest)
  assert.equal(update(0, 0, false, 0, 0, 1.99), false)
  assert.deepEqual(poseOf(root), rest)
  assert.equal(pet(10), true)
  assert.equal(update(14), false)
  assert.equal(update(11), false)
})

test('a touch leaves the reading farewell intact and the cat on its cushion', () => {
  const cat = sleepingCat(),
    story = sleepingCat()
  const paws = cat.root.position.clone()
  cat.pet(0)
  for (const t of [0.19, 0.85, 1.16, 1.56, 2.22]) {
    for (const [reader, glance, tail] of [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0.15],
      [0, 0.23, 1],
      [0.5, 0.5, 0.5],
    ]) {
      cat.update(12.5, reader, false, glance, tail, t)
      if (glance === 1 || tail === 1) {
        story.update(12.5, reader, false, glance, tail)
        assert.deepEqual(poseOf(cat.root), poseOf(story.root))
      }
      onCushion(cat.root, paws)
    }
  }
})
