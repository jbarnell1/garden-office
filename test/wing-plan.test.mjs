import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOffice } from '../public/work.js'
import { sampleRoles, choreography } from '../public/architect.js'
import { clear, floorPlan, tableArrival, passage, route, dist } from '../public/blocking.js'
import { elevation } from '../public/building.js'
import { departmentPlan, departments } from '../public/hq-visit.js'
import { roomTemplates } from '../public/room-templates.js'
import { miniature } from '../public/miniature.js'
import { buildAtelier } from '../public/atelier.js'
import { Raycaster, Vector3 } from '../public/three.js'

function checkWalk(plan, walk) {
  let last = walk.sample(0)
  for (let i = 1; i <= 180; i++) {
    const next = walk.sample((i * walk.duration) / 180)
    assert.ok(clear(last.position, next.position, plan.blocks, 0.23))
    assert.ok(dist(last.position, next.position) <= (1.4 * walk.duration) / 180 + 0.01)
    last = next
  }
}

test('a cottage stacks before expanding and retains its original desks and reachable lift', () => {
  const settings = { ...roomTemplates[0].plan, roles: sampleRoles.slice(0, 3) }
  const office = buildOffice('fixture', settings)
  assert.equal(office.capacity, 2)
  assert.equal(office.floors.length, 2)
  for (const { plan } of office.floors) {
    assert.equal(plan.form, 'cottage')
    const p = floorPlan(plan)
    assert.equal(p.extension, 0)
    for (const i of p.seats.keys()) checkWalk(p, passage(p, i, false, true))
  }
})

test('a linked folder can occupy the annex without exposing its identity in the plan', () => {
  const team = Array.from({ length: 6 }, (_, i) => ({
    id: 'fictional-' + i,
    type: 'working',
    at: 42,
    worktree: 'private-' + i,
    linked: i === 1,
    seat: i + 1,
  }))
  const local = buildOffice('fixture', {}, team, 42)
  assert.equal(local.floors[0].plan.form, 'studio')
  const office = buildOffice('fixture', {}, team, 42, true)
  assert.equal(office.capacity, 4)
  assert.deepEqual(office.assigned, local.assigned)
  const [first] = office.floors
  const plan = floorPlan(first.plan)
  assert.equal(plan.form, 'court')
  assert.ok(plan.seats[1][0] > plan.width / 2)
  assert.ok(plan.passage.wing.front < plan.depth / 2)
  assert.doesNotMatch(JSON.stringify(first.plan), /private|fictional/)
  const restored = buildOffice('fixture', office.settings, team.slice().reverse(), 43, true)
  assert.deepEqual(
    restored.floors.map((f) => f.plan.stations),
    office.floors.map((f) => f.plan.stations),
  )
  assert.equal(restored.floors[0].people[1].id, team[1].id)
})

test('both bridges carry real work, never crossing water, the setback or the open edge', () => {
  const crossed = new Set()
  for (const [width, depth] of [
    [12.4, 9.8],
    [14, 11],
    [16.4, 11],
    [17.6, 12.6],
  ]) {
    for (const glass of [true, false]) {
      const settings = { width, depth, glass, roles: sampleRoles }
      const office = buildOffice('fixture', settings, null, 0, true)
      const layout = elevation(office.floors)
      const first = office.floors[0]
      const plan = floorPlan(first.plan)
      const { bridges, court, wing } = plan.passage
      assert.equal(bridges.length, 2)
      assert.equal(layout.passage.wing.front, wing.front)
      assert.equal(Math.abs(wing.front - plan.depth / 2 + plan.frontage.court) < 1e-9, office.capacity === 6)
      assert.equal(plan.seats.filter(([x]) => x > width / 2).length, office.capacity === 6 ? 2 : 1)
      assert.doesNotMatch(miniature(first), /NaN|Infinity|undefined/)
      const a = [court.x - court.w - 0.5, court.z],
        b = [court.x + court.w + 0.5, court.z]
      assert.ok(!clear(a, b, plan.blocks))
      const detour = route(plan, a, b)
      assert.ok(detour.length > dist(a, b))
      for (const i of plan.seats.keys()) {
        checkWalk(plan, passage(plan, i, true, true))
        const other = (i + 1) % plan.seats.length
        for (const kind of ['visit', 'review', 'read', 'board', 'coffee', 'lift']) {
          const clip = choreography(plan, kind, i, other)
          for (const r of clip.routes.filter(Boolean)) {
            for (let k = 1; k < r.points.length; k++) {
              const [x, z] = r.points[k],
                [u, v] = r.points[k - 1]
              assert.ok(clear([x, z], [u, v], plan.blocks))
              if ((x - court.x) * (u - court.x) >= 0) continue
              const middle = z + ((v - z) * (court.x - x)) / (u - x)
              const index = bridges.findIndex((b) => Math.abs(b.z - middle) < b.depth / 2 - 0.25)
              assert.notEqual(index, -1)
              crossed.add(index)
            }
          }
        }
      }
    }
  }
  assert.equal(crossed.size, 2)
})

test('HQ guests arrive on the suspended path at every stop and settle in a meeting chair', () => {
  for (const floor of departments.keys()) {
    const plan = floorPlan(departmentPlan(floor))
    const walk = tableArrival(plan)
    assert.deepEqual(walk.sample(0).position, plan.lift)
    const seated = walk.sample(walk.duration)
    assert.deepEqual(seated.position, plan.stools[1])
    assert.equal(seated.sit, 1)
    assert.equal(plan.passage.bridges.length, 1)
    assert.ok(plan.lift[0] > plan.width / 2 + 2.5)
    checkWalk(plan, walk)
  }
})

test('the rendered court is an opening in each regional floor and its galleries are level', () => {
  const office = buildOffice('fixture', roomTemplates[2].plan)
  const plan = floorPlan(office.floors[0].plan)
  const { wing, court, bridges } = plan.passage
  for (const region of ['cascadia', 'socal', 'atlantic', 'kyoto', 'venice', 'cape']) {
    const { root, planting } = buildAtelier(plan, region)
    // Six solid surfaces and one of thin leaves.
    assert.ok(root.children.length <= 7)
    planting('Winter')
    root.updateMatrixWorld()
    const sample = (x, z) => {
      const ray = new Raycaster(new Vector3(x, 0.02, z), new Vector3(0, -1, 0))
      return ray.intersectObject(root, true)[0]?.point.y
    }
    assert.ok(sample(court.x, court.z) < -0.08)
    for (const { x, z } of [...bridges, { x: wing.x + 0.27, z: wing.z - 0.14 }]) {
      assert.ok(Math.abs(sample(x, z)) < 0.01, region)
    }
  }
})
