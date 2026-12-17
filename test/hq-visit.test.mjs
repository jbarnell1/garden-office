import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../public/three.js'
import { departmentPlan, departments } from '../public/hq-visit.js'
import { centerpiece } from '../public/hq-collection.js'
import { refractor } from '../public/refractor.js'
import { readingCircle } from '../public/reading-circle.js'
import { floorPlan, clear } from '../public/blocking.js'
import { choreography } from '../public/architect.js'
import { buildOffice } from '../public/work.js'
import { floorRise, headland } from '../public/hillside.js'
import { campusPlan } from '../public/campus.js'

test('Maya has one reception, separate from the fictional project cast', () => {
  const offices = buildOffice('canopy').floors
  assert.equal(departments[0].host, 'Maya')
  assert.equal(
    offices.some((f) => f.people.some((p) => p?.name === 'Maya')),
    false,
  )
  assert.notEqual(offices[0].plan.looks[0], departmentPlan(0).looks[0])
  assert.equal(departments.length, 4)
})
test('all four HQ objects fit their reserved plot and leave walking routes', () => {
  for (const floor of departments.keys()) {
    const plan = floorPlan(departmentPlan(floor))
    const piece = centerpiece(T, floor)
    const bounds = new T.Box3().setFromObject(piece, true)
    assert.equal(plan.headquarters, true)
    for (const axis of ['x', 'z']) {
      assert.ok(bounds.min[axis] >= -0.8 && bounds.max[axis] <= 0.8)
    }
    assert.ok(bounds.max.y < 2.4 && bounds.min.y >= -0.001)
    assert.equal(!!piece.getObjectByName('rotor'), floor >= 2)
    for (const kind of ['coffee', 'read']) {
      const scene = choreography(plan, kind)
      assert.ok(scene.duration > 0)
      const fixtures = plan.blocks.filter((block) =>
        ['planter', 'archive', 'drafting', 'reading circle', 'observatory'].includes(block.name),
      )
      for (let step = 0; step <= 80; step++) {
        const frame = scene.sample((scene.duration * step) / 80)
        assert.equal(frame.actors.length, plan.seats.length)
        const [x, z] = frame.actors[0].position
        assert.ok(Number.isFinite(x + z))
        assert.ok(
          clear([x, z], [x, z], fixtures, 0.18),
          departments[floor].name + ' · ' + kind + ' · ' + step,
        )
      }
    }
  }
})
test('telescope and reading circle stay on the terrace and outside the lift threshold', () => {
  for (const [floor, key, model] of [
    [2, 'lounge', readingCircle(departments[2].lounge)],
    [3, 'telescope', refractor(T)],
  ]) {
    const room = floorPlan(departmentPlan(floor))
    if (key === 'telescope') model.position.set(room[key][0], 0.11, room[key][1])
    const bounds = new T.Box3().setFromObject(model, true)
    assert.ok(bounds.min.y >= -0.001 && bounds.max.y < 2.6)
    assert.ok(bounds.max.x < room.width / 2 - 0.35)
    assert.ok(bounds.max.z < room.depth / 2 - 0.25 && bounds.min.z > -room.depth / 2 + 0.35)
  }
})
test('a cutaway exposes one full facade per floor with the ground fixed below it', () => {
  const scene = new T.Scene()
  const update = headland(scene, departmentPlan(0), 'Spring', 'cascadia')
  const tiers = ['Lower storey', 'Conservatory 1', 'Conservatory 2'].map((name) =>
    scene.getObjectByName(name),
  )
  const garden = scene.getObjectByName('Alpine headland')
  for (const floor of [0, 2, 1, 3, 0]) {
    update(true, 0, 725, floor)
    assert.equal(tiers.filter((t) => t.visible).length, floor)
    assert.equal(-garden.position.y, floorRise(floor))
    for (let i = 0; i < floor; i++) {
      assert.equal(tiers[i].scale.y, 1)
      assert.ok(Math.abs(tiers[i].position.y - garden.position.y - floorRise(i + 1) + 0.225) < 1e-5)
    }
  }
  update(false, 0, 725, 3)
  assert.ok(tiers.every((t) => !t.visible))
})

test('one shared island fits alongside a full shelf without changing the six project cap', () => {
  assert.throws(() => campusPlan(7, 1))
  for (const aspect of [0.45, 1.7]) assert.equal(campusPlan(7, aspect, true).sites.length, 7)
})
