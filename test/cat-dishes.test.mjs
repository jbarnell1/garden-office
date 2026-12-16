import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/three.js'
import { catDishes } from '../public/cat-dishes.js'

test('a compact mat with reachable water, food and matching raised lips', () => {
  const { root } = catDishes()
  const box = new T.Box3().setFromObject(root)
  assert.ok(box.min.x >= -0.315 && box.max.x <= 0.315)
  assert.ok(box.min.z >= -0.155 && box.max.z <= 0.155)
  assert.ok(box.min.y >= 0 && box.max.y < 0.081)
  const top = (x, z) => {
    const ray = new T.Raycaster(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0))
    return ray.intersectObject(root, false)[0].point.y
  }
  assert.ok(Math.abs(top(-0.16, 0) - 0.064) < 0.001)
  assert.ok(Math.abs(top(0.16, 0) - 0.07) < 0.004)
  for (const x of [-0.16, 0.16]) assert.ok(top(x, 0.11) > 0.075)
  // The seam between the end braid and the straight run must close.
  assert.ok(top(-0.164, 0.145) > 0.006)
})

test('one baked station at rest and a single reusable ripple over the water while lapping', () => {
  const { root, update } = catDishes()
  const [ring] = root.children
  assert.equal(root.children.length, 1)
  assert.equal(ring.visible, false)
  const geometry = ring.geometry
  let width = 0
  for (const lap of [0.1, 0.5, 0.9]) {
    update(lap)
    assert.ok(ring.visible && ring.geometry === geometry)
    const box = new T.Box3().setFromObject(ring)
    assert.ok(box.min.x > -0.26 && box.max.x < -0.06)
    assert.ok(box.min.z > -0.1 && box.max.z < 0.1)
    assert.ok(box.max.y > 0.064 && box.max.y < 0.07)
    assert.ok(box.max.x - box.min.x > width)
    width = box.max.x - box.min.x
  }
  update(1)
  assert.equal(ring.visible, false)
  update(0.5)
  update(0)
  assert.equal(ring.visible, false)
})
