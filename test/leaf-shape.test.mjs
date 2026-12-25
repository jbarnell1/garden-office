import assert from 'node:assert/strict'
import test from 'node:test'
import { leafBrush } from '../public/leaf-shape.js'
import { Vector3 } from '../public/three.js'

test('a leaf is lit from the side its faces are drawn on, and only folds at the midrib', () => {
  for (const points of [3, 4, 8]) {
    const leaf = leafBrush([], [], points)
    leaf(new Vector3(0, 1, 0), 0.7, 0.4, 0.2, 0.1, 0.05, 0x5a783d)
    const { position, normal, color } = leaf.geometry().attributes
    assert.equal(position.count, normal.count)
    assert.equal(position.count, color.count)
    const at = (a, i) => new Vector3().fromBufferAttribute(a, i)
    const seen = new Map()
    for (let i = 0; i < position.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(position, i + k))
      const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      for (let k = 0; k < 3; k++) {
        const n = at(normal, i + k)
        assert.ok(Math.abs(n.length() - 1) < 1e-5)
        assert.ok(n.dot(face) > 0.5, `${points}: ${n.dot(face)}`)
        const key = at(position, i + k).toArray().map((v) => v.toFixed(5)).join()
        seen.set(key, (seen.get(key) ?? new Set()).add(n.toArray().map((v) => v.toFixed(3)).join()))
      }
    }
    // One direction for each half: two along the midrib, one along an edge.
    assert.ok([...seen.values()].every((directions) => directions.size <= 2))
    assert.equal([...seen.values()].filter((directions) => directions.size === 1).length, 2 * (points - 1))
  }
})
