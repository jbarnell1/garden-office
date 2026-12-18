import test from 'node:test'
import assert from 'node:assert/strict'
import { courtyard, gardenFootprint } from '../public/courtyard.js'
import { locations } from '../public/climate.js'
import { bend } from '../public/garden-walk.js'
import { Box3 } from '../public/three.js'
import { roofline } from '../public/roof.js'
import { readPostcard, postcards } from '../public/postcards.js'

test('corner gardens grow outwards without crossing the curved stair', () => {
  for (const width of [9, 10, 11, 12.8, 14, 16, 18])
    for (const depth of [8, 10.4, 14])
      for (let floor = 0; floor <= 3; floor++) {
        const { length, span, x, z } = gardenFootprint(width, depth, floor)
        assert.ok(x + span / 2 > -width / 2)
        for (let t = 0; t < length; t += 0.05) assert.ok(x + span / 2 + 0.67 < bend(t))
        assert.ok(z - length / 2 < depth / 2)
      }
  assert.ok(gardenFootprint(16, 10).span > gardenFootprint(10, 10).span)
})
test('every postcard reaches a distinct studio with a finite, bounded roof and garden', () => {
  assert.deepEqual(
    postcards.map((p) => readPostcard(p.link).light.region),
    Object.keys(locations),
  )
  const roofs = new Set()
  for (const region of Object.keys(locations)) {
    const plan = { width: 12.8, depth: 10.4, height: 6.96, floor: 0 }
    const signature = []
    function part(kind, tint, x, y, z, w, h, d, ...angles) {
      assert.ok([x, y, z, w, h, d, ...angles].every(Number.isFinite))
      signature.push([kind, tint])
    }
    roofline(region, plan, 'Spring', {
      box: (...a) => part('box', ...a),
      part,
      trough() {},
      leaf: 0x334455,
      accent: 0x778899,
    })
    roofs.add(JSON.stringify(signature))
    const { root, pose } = courtyard(plan, region)
    root.updateMatrixWorld()
    const bounds = new Box3().setFromObject(root)
    assert.ok(bounds.max.x < -3 && bounds.max.y < 3.18 && bounds.min.z > plan.depth / 2 - 0.44, region)
    let draws = 0,
      triangles = 0
    root.traverse((o) => {
      if (o.geometry) {
        draws++
        triangles += o.geometry.index.count / 3
      }
    })
    assert.ok(draws <= 7 && triangles < 35000)
    const poseAt = (t) => {
      pose(t)
      root.updateMatrixWorld()
      return root.children.flatMap((m) => [...m.matrixWorld.elements])
    }
    const still = poseAt(0)
    const playing = poseAt(2.52)
    if (['kyoto', 'venice', 'cape'].includes(region)) assert.notDeepEqual(still, playing)
    assert.deepEqual(still, poseAt(0))
  }
  assert.equal(roofs.size, 6)
})
test('the headquarters atrium fits below the next floor and never duplicates wildlife upstairs', () => {
  for (const headquarters of [true, false]) {
    const { root } = courtyard({ width: 12, depth: 10, floor: 1, headquarters }, 'kyoto')
    assert.equal(root.children.length, 1)
    assert.ok(new Box3().setFromObject(root).max.y < 3.18)
  }
})
