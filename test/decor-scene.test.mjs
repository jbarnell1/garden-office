import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, PerspectiveCamera, Vector3 } from '../public/three.js'
import { createAmbience } from '../public/ambience.js'
import { floorPlan } from '../public/blocking.js'
import { cleanDecor, decorChoices } from '../public/decor.js'
import { decorateRooms, decorSpots, decorView } from '../public/decor-scene.js'
import { aimLens, fitLens } from '../public/lens.js'
import { readingNook } from '../public/nook.js'

const plans = [
  floorPlan({ width: 9.6, depth: 7.6, glass: true, garden: false }),
  floorPlan({ width: 17.6, depth: 12.6, glass: false, floor: 1 }),
]
const collections = decorChoices.rug.map((_, i) =>
  cleanDecor(Object.fromEntries(Object.entries(decorChoices).map(([name, items]) => [name, items[i]]))),
)
const noop = () => {}
const furnishing = (root, name) => root.getObjectByName('Decor ' + name)

function staysInside(mesh, block) {
  const { min, max } = new Box3().setFromObject(mesh)
  assert.ok(min.x >= block.x - block.w && max.x <= block.x + block.w, block.name)
  assert.ok(min.z >= block.z - block.d && max.z <= block.z + block.d, block.name)
  return { min, max }
}

test('gallery, planter and rug remain inside their surfaces on compact and loft plans', () => {
  const decorate = decorateRooms(noop, noop)
  for (const plan of plans) {
    const room = new Group()
    const before = structuredClone(plan)
    const dressing = decorate(plan, room, { cover: noop })
    for (const region of ['cascadia', 'atlantic', 'socal'])
      for (const choices of collections) {
        dressing.apply(choices, region)
        const block = (name) => plan.blocks.find((b) => b.name === name)
        const gallery = staysInside(furnishing(room, 'gallery'), block('console'))
        assert.ok(gallery.min.y >= 0.518 && gallery.max.y < 0.91)
        assert.ok(gallery.min.z >= -plan.depth / 2 + 0.142 && gallery.max.z <= -plan.depth / 2 + 0.449)
        if (plan.glass) assert.ok(gallery.max.x < plan.study.x - 0.035)
        const planter = furnishing(room, 'planter')
        assert.equal(!!planter, !!choices.planter)
        if (planter) {
          const box = staysInside(planter, block('low garden'))
          assert.ok(box.min.y > 0.265 && box.max.y < 0.9)
        }
        const rug = furnishing(room, 'rug')
        const { min, max } = new Box3().setFromObject(rug)
        assert.ok(min.y > 0 && max.y < 0.012)
        assert.ok(Math.abs(max.x - min.x - 3.0888) < 0.0001 && Math.abs(max.z - min.z - 2.64) < 0.0001)
        assert.equal(rug.castShadow, false)
        let draws = 0,
          triangles = 0
        room.traverse(({ geometry: g, material }) => {
          if (!g) return
          draws++
          triangles += (g.index?.count ?? g.attributes.position.count) / 3
          assert.ok(g.attributes.normal.array.every(Number.isFinite))
          if (material.vertexColors) assert.ok(g.attributes.color.array.every(Number.isFinite))
        })
        assert.ok(draws <= 5 && triangles < 10000)
      }
    assert.deepEqual(plan, before)
  }
})

test('changing a spot replaces only that piece and never disposes a matching lift landing', () => {
  const prepared = [],
    disposed = []
  const decorate = decorateRooms(
    (x) => prepared.push(x),
    (x) => disposed.push(x),
  )
  const room = new Group(),
    landing = new Group()
  const a = decorate(plans[0], room, { cover: noop })
  const b = decorate(plans[1], landing, { cover: noop })
  const original = collections[3]
  a.apply(original, 'atlantic')
  b.apply(original, 'atlantic')
  a.apply({ ...original }, 'atlantic')
  assert.equal(prepared.length, 6)
  assert.equal(disposed.length, 0)
  const lamp = room.getObjectByName('Planter lights')
  const upstairs = landing.getObjectByName('Planter lights')
  assert.notEqual(lamp.geometry, upstairs.geometry)
  assert.notEqual(lamp.material, upstairs.material)
  a.lighting(0.62)
  const dim = lamp.material.emissiveIntensity
  a.lighting(1)
  assert.ok(dim > 0 && lamp.material.emissiveIntensity > dim)
  assert.equal(upstairs.material.emissiveIntensity, 0)
  const model = furnishing(room, 'gallery')
  a.apply(original, 'socal')
  assert.deepEqual(
    disposed.map((x) => x.uuid),
    [model.uuid],
  )
  assert.notEqual(furnishing(room, 'gallery'), model)
  assert.equal(lamp, room.getObjectByName('Planter lights'))
  for (let i = 0; i < 20; i++) {
    a.apply({ ...original, planter: i % 2 ? 'lanterns' : 'herbs' }, 'socal')
    assert.equal(room.children.length, 3)
    assert.equal(disposed.length, i + 2)
  }
  a.apply({}, 'socal')
  assert.equal(room.children.length, 2)
  assert.ok(disposed.every((x) => !x.parent))
  assert.equal(prepared.length - disposed.length, room.children.length + landing.children.length)
  assert.equal(landing.getObjectByName('Planter lights'), upstairs)
})

test('each fabric re-dyes the current upholstery and linen restores the exact original', () => {
  for (const plan of plans) {
    const nook = readingNook(plan)
    const [bench, cat] = nook.root.children
    const { color } = bench.geometry.attributes
    const original = color.array.slice()
    for (const fabric of decorChoices.nook.slice(1)) {
      const version = color.version
      nook.cover(fabric)
      nook.cover(fabric)
      assert.equal(color.version, version + 1)
      assert.ok(color.array.some((v, i) => v !== original[i]))
      nook.update(12, 0.12, false)
      assert.equal(nook.root.children[1], cat)
    }
    nook.cover()
    assert.deepEqual(color.array, original)
  }
})

test('replacing seasonal flowers preserves weather and resetting restores the current season', () => {
  const room = new Group(),
    blooms = new Group()
  blooms.name = 'Planter blooms'
  const { update } = createAmbience(room, plans[0], blooms)
  assert.equal(blooms.visible, true)
  for (const season of ['Spring', 'Winter']) {
    update({ season, seasonalPlanter: false, rain: true })
    assert.equal(blooms.visible, false)
    assert.equal(room.getObjectByName(season).visible, false)
    assert.equal(room.getObjectByName('Rain on glass').visible, true)
    update({ season })
    assert.equal(blooms.visible, season === 'Spring')
    assert.equal(room.getObjectByName(season).visible, true)
  }
})

test('overview pins land in canvas coordinates and detail views frame their target on both axes', () => {
  const camera = new PerspectiveCamera()
  assert.deepEqual(decorSpots(undefined, camera, 880, 640), [])
  for (const plan of plans)
    for (const [w, h] of [
      [347, 490],
      [972, 516],
    ]) {
      const fit = (az, el) => fitLens(w / h, az, el, plan.width, plan.depth, 3.36, 1.3)
      aimLens(camera, fit(0.495, 0.285), new Vector3(0, 1.3, 0), 1)
      const pins = decorSpots(plan, camera, w, h)
      assert.deepEqual(
        pins.map((p) => p.id),
        Object.keys(decorChoices),
      )
      for (const { id, left, top } of pins) {
        assert.ok(left > 0 && left < w && top > 0 && top < h)
        const { at, az, el, halfWidth, halfHeight } = decorView(plan, id)
        const lens = fit(az, el)
        aimLens(
          camera,
          lens,
          at,
          (lens.distance * lens.tangent) / Math.max(halfHeight, halfWidth / lens.aspect),
        )
        const point = at.project(camera)
        assert.ok(Math.abs(point.x) + Math.abs(point.y) < 1e-10)
      }
      assert.equal(decorView(plan, '__proto__'), undefined)
    }
})
