import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, DirectionalLight } from '../public/three.js'
import { buildAtelier } from '../public/atelier.js'
import { facadeKit, finish } from '../public/architecture.js'
import { roofline } from '../public/roof.js'
import { windowLight } from '../public/daylight.js'

const regions = ['cascadia', 'atlantic', 'socal']
const sizes = [
  { width: 9.6, depth: 7.6, floor: 0, glass: true },
  { width: 17.6, depth: 12.6, floor: 1, glass: false },
]

test('regional cutaways keep the slab level, windows transparent and all walkways clear', () => {
  for (const plan of [...sizes, ...sizes.map((p) => ({ ...p, floor: 1 - p.floor }))]) {
    const profiles = new Set()
    for (const region of regions) {
      const { root, lighting } = buildAtelier(Object.freeze(plan), region)
      const bounds = new Box3().setFromObject(root)
      profiles.add(bounds.max.y)
      assert.equal(root.userData.architecture, finish(region).name)
      assert.ok(root.children.length <= 6, 'bake details into the existing surface draws')
      let triangles = 0
      const glass = root.children.filter(({ material }) => material.transparent)
      assert.equal(glass.length, 1)
      assert.equal(glass[0].material.color.getHex(), finish(region).glass)
      assert.equal(glass[0].material.depthWrite, false)
      assert.ok(glass[0].material.opacity < 0.2)
      for (const mesh of root.children) {
        const geometry = mesh.geometry
        const vertices = geometry.attributes.position
        triangles += vertices.count / 3
        for (const key of ['color', 'position', 'normal', 'uv'])
          assert.ok(geometry.attributes[key].array.every(Number.isFinite))
        // Anything above an inlay must be at the rear or left perimeter.
        // Keep the entire interior free for the planner and moving characters.
        for (let i = 0; i < vertices.count; i++) {
          if (vertices.getY(i) < 0.005) continue
          const alongRear = vertices.getZ(i) < 1.1 - plan.depth / 2
          const alongLeft = vertices.getX(i) < 1.1 - plan.width / 2
          assert.ok(alongRear || alongLeft)
          if (Math.abs(vertices.getX(i)) < 1.12 && vertices.getY(i) < 2.5)
            assert.ok(vertices.getZ(i) <= 0.5 - plan.depth / 2, 'cabinet detail must fit within the console')
        }
      }
      assert.ok(triangles < 30000)
      assert.ok(bounds.min.y > -0.25 && bounds.max.y < 4.2)
      const lamps = root.children.filter(({ material }) => material.emissive.getHex() !== 0)
      assert.equal(lamps.length, 1, 'all interior lamps use the same circuit')
      const lamp = lamps[0].material
      assert.equal(lamp.emissive.getHex(), finish(region).light)
      const noon = lamp.emissiveIntensity
      lighting(1)
      const night = lamp.emissiveIntensity
      lighting(0.5)
      assert.ok(noon < lamp.emissiveIntensity && lamp.emissiveIntensity < night)
      lighting(0)
      assert.equal(lamp.emissiveIntensity, noon)
    }
    assert.equal(profiles.size, regions.length)
  }
})

test('pendants, hall windows and entry lamps share one exterior draw, independent of region switches', () => {
  const lights = new Set()
  for (const region of regions) {
    const kit = facadeKit(region, 'Winter')
    for (let i = 0; i < 50; i++) kit.lamp(i, 2.5, 0, 0.22, 0.15, 0.22)
    kit.part('lamp', 0xb7d2c6, 0, 2.1, 0, 0.91, 0.43, 0.05)
    const group = kit.finish(new Group())
    assert.equal(group.children.length, 1)
    const [batch] = group.children
    assert.equal(batch.count, 51)
    assert.equal(batch.castShadow, false)
    assert.equal(batch.receiveShadow, false)
    assert.equal(batch.material.emissiveIntensity, 0)
    kit.lighting(0.5)
    const sunset = batch.material.emissiveIntensity
    kit.lighting(1)
    assert.ok(sunset > 0 && batch.material.emissiveIntensity > sunset && batch.material.emissiveIntensity < 1)
    lights.add(batch.material.emissive.getHex())
    kit.lighting(0)
    assert.equal(batch.material.emissiveIntensity, 0)
  }
  assert.equal(lights.size, regions.length)
})

function roof(region, plan, season) {
  const kit = facadeKit(region, season)
  roofline(region, plan, season, kit)
  return kit.finish(new Group())
}

test('roof profiles fit both footprints, independent of floor count and neighbouring buildings', () => {
  for (const region of regions)
    for (const plan of sizes) {
      const height = plan.floor ? 45.24 : 3.48
      const layout = { ...plan, height }
      const first = roof(region, layout, 'Spring')
      const second = roof(region, layout, 'Winter')
      for (const group of [first, second]) {
        assert.ok(group.children.length > 0 && group.children.length <= 8)
        const bounds = new Box3().setFromObject(group)
        assert.ok(bounds.min.y >= height - 0.01 && bounds.max.y <= height + 3.5)
        assert.ok(bounds.min.z > -plan.depth / 2 - 0.78 && bounds.max.z < plan.depth / 2 + 0.78)
        assert.ok(bounds.min.x > -plan.width / 2 - 0.78 && bounds.max.x < plan.width / 2 + 0.78)
        for (const mesh of group.children) {
          assert.ok(mesh.isInstancedMesh)
          assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
          assert.ok(mesh.instanceColor.array.every(Number.isFinite))
        }
      }
      for (const mesh of first.children) {
        for (const other of second.children) {
          assert.notEqual(mesh.geometry, other.geometry)
          assert.notEqual(mesh.material, other.material)
        }
      }
    }
})

test('daylight follows the active glazing even at identical weather and time', () => {
  const room = new Group()
  const shafts = windowLight(room, sizes[0])
  const sun = new DirectionalLight()
  sun.position.set(-1, 1, -1)
  const uniforms = room.getObjectByName('Window light').material.uniforms
  for (const region of [...regions, 'cascadia']) {
    shafts(sun, { region }, 0)
    assert.equal(uniforms.sash.value, region === 'atlantic')
    assert.equal(uniforms.arcade.value, region === 'socal')
  }
})
