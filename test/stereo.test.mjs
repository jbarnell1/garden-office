import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, PerspectiveCamera, Raycaster } from '../public/three.js'
import { floorPlan } from '../public/blocking.js'
import { decorChoices } from '../public/decor.js'
import { galleryObject } from '../public/decor-objects.js'
import { decorView } from '../public/decor-scene.js'
import { fitLens, aimLens } from '../public/lens.js'
import { createStereo, stereoView, updateStereo } from '../public/stereo.js'
import { recordSpots, separated } from '../public/stereo-picking.js'

const compact = floorPlan({ width: 9.6, depth: 7.6, glass: true })
const loft = floorPlan({ width: 17.6, depth: 12.6, glass: false, floor: 1 })
const records = ['cascadia', 'socal', 'atlantic']

// Only the printing stage needs a browser. Keep real geometry, materials,
// textures, scene transforms, and Three.js ray tests in Node.
function build(plan = compact) {
  const noop = () => {}
  const gradient = () => ({ addColorStop: noop })
  const context = {
    scale: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    arc: noop,
    beginPath: noop,
    createLinearGradient: gradient,
    createConicGradient: gradient,
  }
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  globalThis.Path2D = class {}
  try {
    return createStereo(plan)
  } finally {
    delete globalThis.document
    delete globalThis.Path2D
  }
}

test('a stereo fits the existing console, below the board and clear of every gallery choice', () => {
  for (const plan of [compact, loft]) {
    const deck = build(plan)
    assert.equal(deck.name, 'garden-stereo')
    const { min, max } = new Box3().setFromObject(deck)
    const desk = plan.blocks.find((b) => b.name === 'console')
    assert.ok(min.x >= desk.x - desk.w && max.x <= desk.x + desk.w)
    assert.ok(min.z >= desk.z - desk.d && max.z <= desk.z + desk.d)
    assert.ok(Math.abs(min.y - 0.519) < 1e-6 && max.y < 0.885)
    for (const region of records)
      for (const kind of decorChoices.gallery) {
        const prop = galleryObject(kind, region)
        prop.position.copy(decorView(plan, 'gallery').at)
        assert.ok(new Box3().setFromObject(prop).min.x > max.x)
      }
  }
})

test('all five physical buttons and jackets have clear sight lines and distinct touch centres', () => {
  const camera = new PerspectiveCamera()
  const ray = new Raycaster()
  for (const plan of [compact, loft]) {
    const deck = build(plan)
    const { at, az, el, halfWidth, halfHeight } = stereoView(plan)
    for (const [w, h] of [
      [288, 405],
      [320, 450],
      [750, 330],
      [1366, 768],
    ]) {
      const lens = fitLens(w / h, az, el, plan.width, plan.depth, 3.36, 1.52 - 0.93 * Math.sin(el))
      aimLens(
        camera,
        lens,
        at,
        (lens.distance * lens.tangent) / Math.max(halfHeight, halfWidth / lens.aspect),
      )
      for (const record of records) {
        updateStereo(deck, { record, motion: false, power: true })
        deck.updateMatrixWorld()
        const spots = recordSpots(deck, camera, w, h)
        assert.ok(separated(spots), JSON.stringify(spots))
        assert.equal(separated(spots.map(({ id, x, y }) => ({ id, x: x / 10, y: y / 10 }))), false)
        assert.deepEqual(
          spots.map((s) => s.id),
          ['power', ...records, 'volume'],
        )
        for (const { id, x, y } of spots) {
          assert.ok(x >= 22 && y >= 22 && x < w - 22 && y < h - 22)
          ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, camera)
          assert.equal(ray.intersectObject(deck)[0]?.object.name, id)
          for (const other of spots)
            if (other.id !== id) assert.ok(Math.hypot(other.x - x, other.y - y) >= 44)
        }
      }
    }
  }
})

test('arm lifts before sweeping, jackets settle independently, and a reversal retraces the arc', () => {
  const deck = build()
  const arm = deck.getObjectByName('tonearm').rotation
  const lamp = deck.getObjectByName('power').material.emissive
  const first = deck.getObjectByName('cascadia')
  const next = deck.getObjectByName('socal')
  const advance = (time, power = true) => updateStereo(deck, { time, power, record: 'socal' })
  const rest = next.position.y,
    up = first.position.y
  assert.equal(lamp.getHex(), 0)
  assert.equal(advance(50), true)
  assert.notEqual(lamp.getHex(), 0)
  advance(50.04)
  assert.ok(arm.x < 0 && Math.abs(arm.y) < 1e-8)
  assert.ok(next.position.y > rest && next.position.y < up)
  assert.equal(advance(50.3), true)
  assert.equal(next.position.y, up)
  assert.equal(first.position.y, rest)
  assert.equal(advance(50.4), false)
  assert.ok(arm.y < -0.5 && Math.abs(arm.x) < 1e-8)
  assert.equal(advance(51, false), true)
  assert.equal(lamp.getHex(), 0)
  assert.equal(advance(51.2, false), true)
  const mid = arm.y
  assert.ok(mid < 0 && mid > -0.5)
  assert.equal(advance(51.22), true)
  assert.equal(arm.y, mid)
  assert.equal(advance(51.5), false)
  assert.equal(advance(52, false), true)
  assert.equal(advance(53, false), false)
  assert.ok(Math.abs(arm.y) < 1e-8)
})

test('motion pauses mid-cue without lost selection or extra frames, and the disc resumes at its last angle', () => {
  const deck = build()
  const spin = deck.getObjectByName('disc')
  const dial = deck.getObjectByName('volume')
  const lamp = deck.getObjectByName('power').material.emissive
  updateStereo(deck, { power: true, time: 0 })
  updateStereo(deck, { power: true, time: 0.09 })
  const angle = spin.rotation.y
  assert.ok(Math.abs(angle + Math.PI * 0.1) < 1e-8)
  const oldColour = spin.material.color.getHex()
  const now = { power: true, record: 'atlantic', motion: false, volume: 0.8 }
  assert.equal(updateStereo(deck, { ...now, time: 0.1 }), false)
  assert.notEqual(spin.material.color.getHex(), oldColour)
  assert.ok(dial.rotation.z < 0 && lamp.getHex())
  assert.equal(updateStereo(deck, { ...now, time: 50 }), false)
  assert.equal(spin.rotation.y, angle)
  assert.equal(updateStereo(deck, { ...now, motion: true, time: 60 }), false)
  assert.equal(spin.rotation.y, angle)
  assert.equal(updateStereo(deck, { ...now, motion: true, time: 60.5 }), false)
  assert.notEqual(spin.rotation.y, angle)
  updateStereo(deck, { motion: false, power: false, time: 61 })
  const stopped = spin.rotation.y
  assert.equal(updateStereo(deck, { time: 67 }), false)
  assert.equal(spin.rotation.y, stopped)
})

test('the room and lift landing can dispose their prints and geometry independently', () => {
  const from = build(),
    to = build(loft)
  let triangles = 0
  const maps = new Set()
  for (const [i, { geometry, material, castShadow }] of from.children.entries()) {
    const other = to.children[i]
    assert.notEqual(geometry, other.geometry)
    assert.notEqual(material, other.material)
    if (material.map) {
      assert.notEqual(material.map, other.material.map)
      maps.add(material.map)
    }
    assert.ok(geometry.attributes.position.array.every(Number.isFinite))
    assert.equal(castShadow, false)
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3
  }
  assert.ok(from.children.length <= 10 && triangles < 7000)
  assert.equal(maps.size, 5)
  assert.ok([...maps].every((map) => map.image.width <= 512 && map.image.height <= 512))
})
