import test from 'node:test'
import assert from 'node:assert/strict'
import { courtyard } from '../public/courtyard.js'
import { entrance, frontSweep, planFrontage, terracePlan } from '../public/veranda-plan.js'
import { floorPlan } from '../public/blocking.js'
import { promenadeModel } from '../public/promenade.js'
import { floorEdges } from '../public/canopy-view.js'
import { buildOffice } from '../public/work.js'
import { postcards } from '../public/postcards.js'
import { terraceVisit } from '../public/terrace-visit.js'
import { shortcut } from '../public/shortcuts.js'

test('a planning studio at street level still has the featured garden', () => {
  const { plan } = postcards[0]
  const { floors } = buildOffice('canopy', plan, null)
  const first = floorPlan(floors[0].plan)
  assert.equal(first.floor, 1)
  assert.equal(first.storey, 0)
  for (const [region, detail] of [
    ['kyoto', 'Koi'],
    ['cascadia', 'Terrace firelight'],
    ['venice', 'Gondola'],
    ['cape', 'Penguin'],
  ]) {
    const upper = floorPlan({ ...floors[1].plan, floor: 0 })
    assert.equal(upper.storey, 1)
    assert.ok(courtyard(first, region).root.getObjectByName(detail))
    assert.equal(courtyard(upper, region).root.getObjectByName(detail), undefined)
    assert.equal(courtyard({ ...first, headquarters: true }, region).root.getObjectByName(detail), undefined)
  }
})

test('every threshold overlaps the floor while the crown fade covers the full extension', () => {
  for (const {
    light: { region },
  } of postcards)
    for (const width of [9.6, 12.8, 17.6])
      for (const storey of [0, 1, 2, 5]) {
        const plan = { width, depth: 10.4, storey, veranda: true }
        const { bounds, x, z, sz, rear } = terracePlan(plan, region)
        assert.deepEqual(floorEdges(plan, region)[1], bounds)
        assert.ok(Math.abs(z + sz * rear - (plan.depth / 2 - 0.14)) < 1e-6)
        const right = bounds.x + bounds.width / 2
        assert.ok(right < -3.3 && right > -width / 2 + 0.85, region)
        assert.ok(bounds.x - bounds.width / 2 < x)
      }
})

test('fire follows the selected place, and weather cannot relight an extinguished bowl', () => {
  const visit = terraceVisit()
  const room = { region: 'cascadia', level: 0 }
  const outside = { ...room, byWindow: 'garden' }
  visit.action(room, 0).use()
  assert.equal(visit.frame(0).libraryLit, false)
  assert.equal(visit.frame(0).bowlLit, true)
  visit.action(outside, 1).use()
  assert.equal(visit.action({ ...outside, rain: true }, 2), undefined)
  assert.equal(visit.action({ ...outside, level: 1 }, 2), undefined)
  assert.match(visit.action(outside, 3).title, /Light/)
  assert.equal(visit.frame(3).bowlLit, false)
})

test('a water visit respects stillness and does not restart while the koi are turning', () => {
  const visit = terraceVisit()
  const place = { region: 'kyoto', level: 0, byWindow: 'garden', motion: true }
  assert.equal(visit.action({ ...place, motion: false }, 1), undefined)
  assert.equal(visit.action({ ...place, level: 1 }, 1), undefined)
  assert.equal(visit.action({ ...place, byWindow: false }, 1), undefined)
  visit.action(place, 1).use()
  visit.action(place, 4).use()
  assert.equal(visit.frame(7, 'kyoto').rippleAge, 6)
  assert.equal(visit.frame(7, 'cape').rippleAge, undefined)
  assert.equal(visit.frame(19, 'kyoto').rippleAge, undefined)
  for (const region of ['venice', 'cape']) {
    visit.action({ ...place, region }, 20).use()
    assert.equal(visit.frame(21, region).rippleAge, 1)
  }
  for (const [key, action] of [
    ['v', 'garden'],
    ['f', 'tend'],
  ]) {
    assert.equal(shortcut({ key }), action)
    assert.equal(shortcut({ key, target: { isContentEditable: true } }), undefined)
    assert.equal(shortcut({ key }, { rows: [] }), undefined)
  }
})

test('the curved walk keeps its flower bed inside the handrail at every width', () => {
  for (const veranda of [false, true])
    for (let width = 9.6; width <= 18; width += 0.4) {
      const depth = 10.4
      const frontage = planFrontage({ width, depth, veranda }, [], 0)
      const front = frontSweep(frontage)
      const [x, z] = frontage.bed
      const half = frontage.bedLength / 2
      assert.ok(half > 0.5, 'a narrow room still has flowers')
      for (const corner of [x - half, x + half]) assert.ok(z + 0.275 < depth / 2 + front(corner) - 0.12)
      assert.ok(Math.abs(front(entrance.right) - entrance.step) < 1e-9)
      assert.ok(Math.abs(front(width / 2) - frontage.reach) < 1e-9)
    }
})

test('each region carries one finite walk from the garden round to the café', () => {
  for (const {
    light: { region },
    plan,
  } of postcards)
    for (const { plan: room } of buildOffice('canopy', plan, null).floors) {
      const model = promenadeModel(room, region)
      const { position } = model.geometry.attributes
      assert.ok(position.array.every(Number.isFinite), region)
      model.geometry.computeBoundingBox()
      const { min, max } = model.geometry.boundingBox
      assert.ok(min.x < -room.width / 2 - 1, 'the return passes the café wall')
      assert.ok(max.z > room.depth / 2 + 0.2, 'the front swells past the old edge')
      assert.ok(model.geometry.index.count / 3 < 9000)
    }
})

test('the garden court adds depth outside the workspace and keeps its shape', () => {
  for (const width of [9.6, 11, 12.8, 17.6])
    for (const depth of [7.6, 10.4, 12.6]) {
      const { floors } = buildOffice('court', { width, depth, roles: Array(12).fill('studio') })
      for (const { plan } of floors) {
        const { court, recess } = plan.frontage
        assert.equal(plan.interior, depth, 'the chosen depth still describes the workspace')
        assert.ok(Math.abs(plan.depth - depth - court) < 1e-9)
        assert.ok(recess >= court + 0.2, `${width} ${depth}`)
        for (const region of ['cascadia', 'kyoto', 'venice', 'cape']) {
          const { sx, sz, z, rear } = terracePlan(plan, region)
          assert.equal(sx, sz, 'round things stay round')
          assert.ok(Math.abs(z + rear * sz - (plan.depth / 2 - recess)) < 1e-9)
        }
        // Someone 0.51 m across, with a hand's width on either side.
        const kyoto = terracePlan(plan, 'kyoto')
        assert.ok(0.79 * kyoto.sx > 0.75, 'the crossing takes one person comfortably')
      }
    }
})
