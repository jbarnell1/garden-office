import test from 'node:test'
import assert from 'node:assert/strict'
import { bend, grade, trail, walkPoint } from '../public/garden-walk.js'
import { plantBorder } from '../public/meadow.js'
import { demoCampus } from '../public/campus.js'
import { createCampus } from '../public/campus-scene.js'

test('the curving walk holds its width and descends onto a graded landing', () => {
  let previous = 0
  for (let j = 0; j < 16; j++) {
    const t = 0.16 + 0.32 * j
    const left = walkPoint(6, t, -0.66)
    const right = walkPoint(6, t, 0.66)
    assert.ok(Math.abs(left.distanceTo(right) - 1.32) < 1e-6)
    assert.ok(left.y < previous)
    previous = left.y
  }
  const x = bend(5.12)
  assert.equal(trail(x), 5.12)
  const landing = grade(x, trail(x), -5)
  assert.ok(landing < previous && previous - landing < 0.16)
  assert.equal(grade(x, trail(x), -1), landing)
  assert.equal(grade(2, 5.12, -1), -1)
})

test('the border is deterministic, regional, clear of paths and goes to seed in winter', () => {
  function patch(region, season = 'Spring', clearPath = () => false) {
    const ind = [],
      points = []
    const weights = plantBorder({
      region,
      season,
      ind,
      clearPath,
      height: () => 0,
      stones: [
        { x: 0, z: 0, r: 0.1 },
        { x: 1, z: 1, r: 0.1 },
        { x: 2, z: 2, r: 0.29 },
      ],
      vertex(x, y, z, c) {
        return points.push([x, y, z, c.getHex()]) - 1
      },
    })
    assert.equal(points.length, weights.length)
    assert.ok(ind.every((i) => i >= 0 && i < points.length))
    if (points.length) assert.ok(weights.includes(0) && weights.some((w) => w > 0))
    return points
  }
  const spring = patch('cascadia')
  assert.deepEqual(patch('cascadia'), spring)
  assert.notDeepEqual(patch('socal'), spring)
  assert.notDeepEqual(patch('atlantic'), spring)
  for (const season of ['Winter', 'Dormant']) {
    const stems = patch('cascadia', season)
    assert.ok(stems.length > 0 && stems.length < spring.length)
  }
  assert.deepEqual(
    patch('socal', 'Autumn', () => true),
    [],
  )
})

test('campus wake follows the hull on resize and stops when time is held', () => {
  let scene
  const renderer = {
    domElement: new EventTarget(),
    clear() {},
    render(s) {
      scene = s
    },
  }
  const size = { w: 390, h: 844 }
  const model = createCampus(renderer, () => size, [
    ...demoCampus('').slice(0, 6),
    { plot: true, region: 'kyoto' },
    { headquarters: true },
  ])
  try {
    for (const [w, h] of [
      [390, 844],
      [1280, 820],
    ]) {
      Object.assign(size, { w, h })
      const labels = model.render(0)
      const boat = scene.getObjectByName('Harbor sloop')
      const water = scene.children.find((o) => o.material?.uniforms?.mooring)
      const { mooring, tide } = water.material.uniforms
      assert.ok(boat.visible)
      const still = boat.position.clone()
      model.render(0)
      assert.deepEqual(boat.position, still)
      model.render(3)
      assert.notDeepEqual(boat.position, still)
      assert.deepEqual(mooring.value.toArray(), [boat.position.x, boat.position.z])
      for (const site of tide.value.slice(0, labels.length)) assert.ok(site.distanceTo(mooring.value) > 14)
    }
  } finally {
    model.dispose()
  }
})
