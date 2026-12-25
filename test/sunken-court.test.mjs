import assert from 'node:assert/strict'
import test from 'node:test'
import { footprint } from '../public/footprint.js'
import { riser } from '../public/levels.js'
import { buildPromenade } from '../public/promenade.js'
import * as T from '../public/three.js'
import { terracePlan } from '../public/veranda-plan.js'
import { buildOffice } from '../public/work.js'

const { DoubleSide } = T

test('nobody standing in a sunken garden can see out under the gallery', () => {
  const { plan } = buildOffice('court', { width: 9.6, depth: 8, veranda: true, glass: true, garden: true }).floors[0]
  for (const region of ['cascadia', 'kyoto', 'venice', 'cape']) {
    const solid = new T.Group()
    const place = (geo, _, __, x, y, z) => {
      const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ side: DoubleSide }))
      mesh.position.set(x, y, z)
      solid.add(mesh)
    }
    const block = (_, tint, x, y, z, a, b, c, yaw = 0) => place(new T.BoxGeometry(a, b, c).rotateY(yaw), _, tint, x, y, z)
    buildPromenade(plan, region, { place, block, turned() {} })
    solid.updateMatrixWorld(true)
    const { garden } = footprint(plan, region)
    const { step } = terracePlan({ ...plan, storey: 0 }, region)
    const ray = new T.Raycaster()
    for (let x = garden.left + 0.5; x < garden.right - 0.45; x += 0.31)
      for (const down of [0.2, 0.5, 0.8]) {
        const y = -riser + step * down - 0.02
        ray.set(new T.Vector3(x, y, garden.front - 0.02), new T.Vector3(0, 0, 1))
        ray.far = 0.3
        assert.ok(ray.intersectObject(solid).length, `${region} is open at ${x.toFixed(2)}, ${y.toFixed(2)}`)
      }
  }
})
