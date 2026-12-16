import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3 } from '../public/three.js'
import { sleepingCat } from '../public/marmalade.js'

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
      assert.deepEqual(root.position, paws)
      for (const [mesh, geometry] of meshes) assert.equal(mesh.geometry, geometry)
      const { min, max } = new Box3().setFromObject(root, true)
      assert.ok(min.x > 0 && max.x < 0.76)
      assert.ok(min.y > 0.45 && min.y < 0.48 && max.y < 0.85)
      assert.ok(min.z > -0.11 && max.z < 0.395)
    }
  }
})
