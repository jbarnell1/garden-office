import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Vector3 } from '../public/three.js'
import { catTree, swingFish } from '../public/cat-tree.js'
import { perch } from '../public/cat-sites.js'
import { sleepingCat } from '../public/marmalade.js'

test('the cushion meets the jump at a flat, unobstructed landing in all directions', () => {
  const tree = catTree()
  const { min, max } = new Box3().setFromObject(tree)
  assert.equal(min.y, 0)
  assert.ok(Math.abs(max.y - perch.y) < 1e-6)
  assert.ok(min.x > -0.36 && max.x < 0.36 && min.z > -0.36 && max.z < 0.36)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (let i = 0; i < 16; i++) {
    const angle = ((i + 0.37) * Math.PI) / 8
    for (const radius of [0.01, 0.18, 0.31]) {
      ray.ray.origin.set(radius * Math.sin(angle), 1, radius * Math.cos(angle))
      const top = ray.intersectObject(tree)[0].point
      assert.ok(Math.abs(top.y - perch.y) < 1e-6)
    }
  }
})

test('Marmalade can curl up and knead without a paw slipping past the piping', () => {
  const { root, update } = sleepingCat()
  root.position.set(0, perch.y, 0)
  const p = new Vector3()
  for (const t of [0, 14.42, 15.04, 89.2]) {
    update(t)
    root.updateMatrixWorld(true)
    let low = Infinity
    root.traverse((mesh) => {
      if (!mesh.isMesh) return
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld)
        low = Math.min(low, p.y)
        if (p.y < perch.y + 0.01) assert.ok(Math.hypot(p.x, p.z) < 0.31)
      }
    })
    assert.ok(low >= perch.y && low < perch.y + 0.003)
  }
})

test('the toy swings after impact and settles without shifting the perch', () => {
  const mesh = catTree()
  const positions = mesh.geometry.attributes.position
  const p = new Vector3()
  for (const t of [-1, 0.19, 0.76, 3.3]) {
    swingFish(mesh, t)
    let motion = 0
    for (let i = 0; i < positions.count; i++) {
      mesh.getVertexPosition(i, p)
      const d = p.distanceTo(new Vector3().fromBufferAttribute(positions, i))
      if (positions.getY(i) >= 0.694 || positions.getX(i) < 0.131) assert.equal(d, 0)
      motion = Math.max(d, motion)
    }
    if (t < 0 || t > 3.25) assert.equal(motion, 0)
    else assert.ok(motion > 0.012 && motion < 0.08)
  }
})

test('the birch, sisal, stitched cushion and fish share one indexed draw per floor', () => {
  const tree = catTree(),
    landing = catTree()
  assert.equal(tree.children.length, 0)
  assert.notEqual(tree.geometry, landing.geometry)
  assert.notEqual(tree.material, landing.material)
  for (const a of Object.values(tree.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
  assert.ok(tree.geometry.attributes.position.count < 7000)
  assert.ok(tree.geometry.index.count / 3 < 12500)
})
