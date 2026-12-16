import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from '../public/three.js'
import { sleepingCat, tabbyHead } from '../public/marmalade.js'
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

test('the tabby stays on the cushion with a fixed anchor and finite, reusable geometry', () => {
  const { root, update } = sleepingCat()
  const paws = root.position.clone()
  const meshes = new Map()
  let vertices = 0
  root.traverse((o) => {
    if (!o.isMesh) return
    meshes.set(o, o.geometry)
    const { position, normal, color } = o.geometry.attributes
    for (const a of [position, normal, color]) assert.ok(a.array.every(Number.isFinite))
    for (const a of Object.values(o.geometry.morphAttributes).flat()) {
      assert.equal(a.count, position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    vertices += position.count
  })
  assert.ok(vertices > 0 && vertices < 20000)
  for (const time of [0, 1, 5.7, 6.02, 8, 12.5, 14.42, 15.04, 17, 88.5, 91]) {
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
  cat.traverse((part) => pose.push(...part.matrix.elements, ...(part.morphTargetInfluences ?? [])))
  return pose
}

test('the nook forwards a deliberate tap and respects reduced motion', () => {
  const { root, update, pet } = readingNook({ nook: [-3, -4], floor: 0 })
  assert.ok(root.getObjectByName('Marmalade'))
  assert.equal(pet(10, true), false)
  assert.equal(pet(10), true)
  assert.equal(update(0, 0, false, 0, 0, 10.4), true)
  assert.equal(update(0, 0, true, 0, 0, 10.5), false)
})

test('a single tap wakes the ear, then the cheek and tail even with a paused story', () => {
  const { root: cat, tail, muzzle: head, update, pet } = sleepingCat()
  const ear = head.children[1]
  const tip = () => tail.getVertexPosition(tail.geometry.attributes.position.count - 1, new Vector3())
  const base = () => tail.getVertexPosition(0, new Vector3())
  const tick = (now) => update(5.7, 0, false, 0, 0, now)
  assert.equal(tick(10), false)
  const rest = poseOf(cat)
  const down = head.position.y,
    curled = tip(),
    anchor = base(),
    asleep = ear.rotation.z
  assert.equal(pet(10), true)
  assert.equal(tick(10.19), true)
  assert.ok(ear.rotation.z < asleep - 0.3)
  assert.deepEqual(tip(), curled)
  assert.equal(pet(10.36), false)
  tick(10.83)
  assert.ok(head.position.y > down + 0.07)
  tick(11.2)
  assert.ok(tip().y > curled.y + 0.045)
  assert.deepEqual(base(), anchor)
  tick(12.06)
  assert.equal(head.position.y, down)
  assert.ok(tip().y > curled.y, 'the tip settles after the cheek')
  assert.equal(tick(12.35), false)
  assert.deepEqual(poseOf(cat), rest)
  assert.equal(pet(12.5), false)
  assert.equal(pet(13.5), true)
})

function forepaws(mesh) {
  const p = new Vector3()
  const paws = [new Box3(), new Box3()]
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, p)
    paws[p.x < -0.142 ? 0 : 1].expandByPoint(p)
  }
  return paws
}

test('kneading shifts weight between front paws with a planted toe through every transfer', () => {
  const { root, update, muzzle } = sleepingCat()
  const rest = forepaws(root)
  const chin = muzzle.position.y
  for (const [t, index] of [
    [14.42, 1],
    [15.04, 0],
    [15.65, 1],
    [16.27, 0],
  ]) {
    update(t)
    const paws = forepaws(root)
    assert.ok(paws[index].max.z > rest[index].max.z + 0.04)
    assert.ok(paws[index].min.y < 0.003 && paws[1 - index].min.y > 0.02)
    assert.ok(muzzle.position.y > chin + 0.044)
  }
  for (let i = 0; i <= 120; i++) {
    update(13 + i * 0.05)
    const [a, b] = forepaws(root)
    assert.ok(Math.min(a.min.y, b.min.y) < 0.003)
  }
  assert.deepEqual(forepaws(root), rest)
  update(14.42, 1)
  assert.deepEqual(forepaws(root), rest)
  update(14.42, 0, true)
  assert.deepEqual(forepaws(root), rest)
})

test('the same face can slowly blink and swivel its ears without sharing posed assets', () => {
  const { root, pose, eyes } = tabbyHead()
  const nap = sleepingCat()
  assert.notEqual(root.geometry, nap.muzzle.geometry)
  assert.deepEqual(root.geometry.attributes.position.array, nap.muzzle.geometry.attributes.position.array)
  const rest = poseOf(root)
  const height = () => new Box3().setFromObject(eyes, true).getSize(new Vector3()).y
  const closed = height()
  pose({ open: 1 })
  assert.ok(height() > closed + 0.009)
  const asleep = poseOf(nap.root)
  pose({ pitch: 0.25, yaw: -0.2, roll: 0.04, leftEar: 0.12, rightEar: -0.08, open: 0.5 })
  assert.deepEqual(poseOf(nap.root), asleep)
  pose()
  assert.deepEqual(poseOf(root), rest)
  nap.update(14)
  const awake = poseOf(nap.root)
  nap.update(14.6)
  assert.equal(nap.muzzle.children[2].morphTargetInfluences[0], 0)
  nap.update(14)
  assert.deepEqual(poseOf(nap.root), awake)
  nap.update(14, 0, true)
  assert.deepEqual(poseOf(nap.root), asleep)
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
