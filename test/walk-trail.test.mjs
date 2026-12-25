import test from 'node:test'
import assert from 'node:assert/strict'
import { floorOf, walkTrail } from '../public/walk-trail.js'
import { planks } from '../public/planks.js'
import { ceilingHeight, walkCeiling } from '../public/walk-ceiling.js'
import { liftAxis } from '../public/wing-plan.js'
import { walkShell } from '../public/walk-shell.js'
import { Box3 } from '../public/three.js'

const spot = (level, x, z, more = {}) => ({ building: '', floor: 'Floor ' + level, level, x, z, yaw: 0.4, pitch: 0, ...more })

test('a chain of jumps leads back to where it began', () => {
  const trail = walkTrail()
  assert.equal(trail.from(spot(0, 1, 1)), undefined)
  const start = spot(0, 1, 1)
  trail.leaving(start)
  trail.landed(spot(2, 4, 0))
  trail.leaving(spot(2, 4.5, 0.4))
  trail.landed(spot(1, -3, 2))
  assert.equal(trail.from(spot(1, -3, 2)), start)
})

test('two quick jumps still remember the first place, before either lands', () => {
  const trail = walkTrail(), start = spot(0, 1, 1)
  trail.leaving(start)
  trail.leaving(spot(0, 5, 5))
  trail.landed(spot(2, 0, 0))
  assert.equal(trail.from(spot(2, 0, 0)), start)
})

test('walking away from where you landed starts a new errand', () => {
  const trail = walkTrail()
  trail.leaving(spot(0, 1, 1))
  trail.landed(spot(2, 4, 0))
  const later = spot(2, -3, 0)
  trail.leaving(later)
  trail.landed(spot(1, 0, 0))
  assert.equal(trail.from(spot(1, 0, 0)), later)
})

test('nothing is offered once you are back, by key or on foot', () => {
  const trail = walkTrail()
  trail.leaving(spot(0, 1, 1))
  trail.landed(spot(2, 4, 0))
  assert.equal(trail.from(spot(0, 1.4, 1.2)), undefined)
  // The same spot upstairs, or at headquarters, is somewhere else.
  assert.ok(trail.from(spot(1, 1, 1)))
  assert.ok(trail.from(spot(0, 1, 1, { building: 'Headquarters · ' })))
  trail.clear()
  assert.equal(trail.from(spot(2, 4, 0)), undefined)
})

test('a floor is followed by name when others open or close below it', () => {
  const mark = spot(2, 0, 0, { floor: 'Loft' })
  assert.equal(floorOf(mark, ['Studio', 'Library', 'Loft']), 2)
  assert.equal(floorOf(mark, ['Studio', 'Loft']), 1)
  assert.equal(floorOf(mark, ['Studio', 'Library']), -1)
})

test('planks cover the whole ceiling, without gaps or slivers', () => {
  const rows = planks(12.5, 9.2, 0.172, 3)
  let area = 0
  for (const { from, to, size } of rows) {
    area += (to - from) * size
    assert.ok(to - from > 0.45 && to <= 12.5 + 1e-9, `${from} to ${to}`)
  }
  assert.ok(Math.abs(area - 12.5 * 9.2) < 1e-6)
})

test('headquarters brings its own walls, and only a roof is added', () => {
  const shell = walkShell({ width: 12.8, depth: 9.6, headquarters: true, storey: 0 }, 'cascadia')
  assert.ok(shell.getObjectByName('Open roof').children.length > 1)
  assert.equal(shell.children.length, 1)
})

test('an upper floor of headquarters has a rail along every open edge but the bridge', () => {
  const room = { width: 10.8, depth: 8.2, headquarters: true }
  const named = (floor, more) => walkShell({ ...room, floor, ...more }, 'cascadia').getObjectByName('Balustrade')
  assert.equal(named(0), undefined, 'reception opens onto the front steps')
  assert.ok(named(1))
  assert.ok(named(3, { telescope: [2, -1] }), 'the observatory keeps its sky and still has a rail')
  const { position } = named(1).geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    assert.ok(y > -0.01 && y < 1.15)
    assert.ok(x < 5 || Math.abs(z - liftAxis) > 0.78, 'the way to the lift is clear')
  }
})

test('every ceiling hangs clear of heads, lamps and the storey above', () => {
  const room = { x0: -6.2, x1: 6.2, z0: -4.6, z1: 3.4 }
  for (const [region, hq] of [['cascadia'], ['kyoto'], ['socal'], ['atlantic'], ['venice'], ['cape'], ['cascadia', true]]) {
    const ceiling = walkCeiling([room], region, undefined, hq)
    const box = new Box3().setFromObject(ceiling)
    assert.ok(box.min.y > 2.76, `${region} reaches down to ${box.min.y}`)
    assert.ok(box.max.y < 3.055, `${region} reaches up to ${box.max.y}`)
    assert.ok(ceilingHeight > 2.964)
    assert.ok(box.min.x > room.x0 - 0.01 && box.max.x < room.x1 + 0.01, region)
    assert.ok(ceiling.children.length <= 2, 'one draw for timber and one for plaster')
  }
})
