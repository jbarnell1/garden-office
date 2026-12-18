import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from '../public/three.js'
import { landmarks } from '../public/landmarks.js'

test('six pairs of shores keep parallax, warm evening lamps and four draws', () => {
  for (const season of ['Spring', 'Winter', 'Dormant']) {
    const silhouettes = new Set()
    for (const region of ['kyoto', 'venice', 'cape', 'socal', 'cascadia', 'atlantic']) {
      const root = new Group()
      const update = landmarks(root, region, season)
      assert.equal(root.children.length, 2)
      let triangles = 0
      for (const shore of root.children) {
        assert.ok(Math.abs(shore.position.length() - 52) < 0.01)
        assert.equal(shore.children.length, 2)
        for (const mesh of shore.children) {
          mesh.geometry.computeBoundingSphere()
          const { radius } = mesh.geometry.boundingSphere
          assert.ok(radius > 0 && radius < 18)
          triangles += mesh.geometry.index.count / 3
        }
        const lamps = shore.children[1].material
        update(0, 0)
        const noon = lamps.color.clone()
        update(0, 1)
        assert.ok(lamps.color.r > noon.r)
      }
      assert.ok(triangles < 25000, region)
      silhouettes.add(triangles)
    }
    assert.equal(silhouettes.size, 6)
  }
})
