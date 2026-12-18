import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Texture, Vector3 } from '../public/three.js'
import { tableGarden } from '../public/table-gardens.js'
import { studios } from '../public/regional-interiors.js'
import { fittingSeat, furnishZones } from '../public/zones.js'
import { floorPlan } from '../public/blocking.js'
import { makeCafe, makeDesk, studioFinishes } from '../public/furniture.js'

test('regional table art stays clear of drawings, maquette and invitation inside and on the veranda', () => {
  for (const region of Object.keys(studios)) {
    for (const floor of [0, 1])
      for (const veranda of [true, false]) {
        const plan = floorPlan({ width: 12.8, depth: 10.4, veranda, floor })
        const [x, z] = plan.table
        const piece = tableGarden(plan, region)
        assert.ok(piece.isMesh && !piece.children.length)
        assert.ok(piece.geometry.index.count / 3 < 4600)
        const { position, normal, color } = piece.geometry.attributes
        assert.equal(normal.count, position.count)
        assert.equal(color.count, position.count)
        piece.updateMatrix()
        const point = new Vector3()
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(piece.matrix)
          assert.ok(Math.abs(point.x - x) < 0.125)
          assert.ok(point.y >= 0.744 && point.y < 0.96)
          assert.ok(point.z - z < (floor ? -0.21 : 0.17))
          assert.ok(Math.hypot(point.x - x, point.z - z) < 0.5)
        }
      }
  }
})

test('all six picture rails share existing batches and each print belongs to the correct desk', () => {
  const room = new Group()
  const gallery = new Texture()
  const desks = Array.from({ length: 6 }, (_, i) => [i * 3, 0])
  furnishZones(room, { desks, zones: desks.map(() => 'studio') }, gallery)
  assert.equal(room.children.length, 3)
  const fittings = room.getObjectByName('Workshop details')
  assert.equal(fittings.material.map, gallery)
  const { position, uv } = fittings.geometry.attributes
  const corners = desks.map(() => 0)
  for (let i = 0; i < position.count; i++) {
    if (uv.getX(i) === 0.5 && uv.getY(i) === 0.5) continue
    const seat = fittingSeat({ object: fittings, faceIndex: Math.floor(i / 3) })
    assert.ok(Math.abs(position.getX(i) - desks[seat][0]) < 0.7)
    corners[seat]++
  }
  assert.deepEqual(corners, [18, 18, 18, 18, 18, 18])
})

test('swapping regions repaints the shared materials in place, even on a cloned landing', (t) => {
  const ctx = new Proxy(
    {},
    {
      get(target, key) {
        return target[key] ?? (() => {})
      },
    },
  )
  const prior = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (prior === undefined) delete globalThis.document
    else globalThis.document = prior
  })
  const finishes = studioFinishes()
  const album = finishes.album
  const machine = makeCafe(finishes).clone().getObjectByName('Espresso machine')
  const picture = makeDesk(0, finishes).clone().getObjectByName('Taped travel photo')
  const tops = machine.children.filter((part) => part.name.startsWith('Espresso housing'))
  assert.equal(tops.length, Object.keys(studios).length)
  const heights = new Set()
  for (const { geometry } of tops) {
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    // Fit the machine behind the counter lip and under the lower coffee shelf.
    assert.ok(min.x > -0.32 && max.x < 0.32 && min.z > -0.24 && max.z < 0.32)
    assert.ok(max.y < 0.63 && min.y > 0.29)
    heights.add(max.y)
    assert.ok((geometry.index?.count ?? geometry.attributes.position.count) / 3 < 3000)
  }
  assert.equal(heights.size, Object.keys(studios).length)
  assert.ok(machine.children.some((mesh) => mesh.material === finishes.enamel))
  assert.ok(picture.children.some((mesh) => mesh.material?.map === album))
  const before = album.version
  finishes.change('cascadia')
  assert.equal(album.version, before)
  for (const region of ['socal', 'atlantic', 'kyoto', 'venice', 'cape', 'cascadia']) {
    finishes.change(region)
    assert.deepEqual(
      tops.filter((part) => part.material.visible).map((part) => part.name),
      ['Espresso housing · ' + region],
    )
    assert.equal(finishes.album, album)
    assert.equal('#' + finishes.enamel.color.getHexString(), studios[region].enamel)
  }
  assert.equal(album.version, before + 6)
})
