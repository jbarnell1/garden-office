import test from 'node:test'
import assert from 'node:assert/strict'
import { courtyard } from '../public/courtyard.js'
import { terracePlan } from '../public/veranda-plan.js'
import { floorPlan } from '../public/blocking.js'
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
