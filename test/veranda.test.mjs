import assert from 'node:assert/strict'
import test from 'node:test'
import { bayCentre, bayDepth, bayRadius, verandaOutline } from '../public/veranda-plan.js'
import { floorPlan, clear } from '../public/blocking.js'
import { buildOffice } from '../public/work.js'
import { choreography, sampleRoles } from '../public/architect.js'
import { postcardLink, readPostcard } from '../public/postcards.js'
import { arrivalSummary } from '../public/arrival-guide.js'

test('each region has a distinct, continuous terrace along the open edge', () => {
  const shapes = new Set()
  for (const region of ['cascadia', 'socal', 'atlantic']) {
    const points = verandaOutline(region)
    shapes.add(JSON.stringify(points))
    assert.equal(Math.max(...points.map((p) => p[1])), bayDepth)
    assert.equal(points[0][0], -bayRadius)
    assert.equal(points.at(-1)[0], bayRadius)
    for (const [i, [x, z]] of points.entries()) {
      assert.ok(z >= 0 && z <= bayDepth)
      assert.ok(!i || x >= points[i - 1][0])
    }
  }
  assert.equal(shapes.size, 3)
})

test('reviews, breaks, lift and desk visits still route safely with projecting meeting bays', () => {
  for (const [width, depth] of [
    [9.6, 7.6],
    [10.8, 8.8],
    [11, 9.8],
    [12.4, 10.2],
    [14, 11.4],
    [16.4, 11.4],
    [17.6, 12.6],
  ]) {
    for (const glass of [true, false]) {
      const settings = { width, depth, garden: true, glass, veranda: true, deskShift: 0, roles: sampleRoles }
      const card = postcardLink(settings, { region: 'socal', season: 'Spring', minute: 870, sky: 'clear' })
      assert.deepEqual(readPostcard(card).plan, settings)
      const base = buildOffice('fixture', { ...settings, veranda: false })
      const expanded = buildOffice('fixture', settings)
      for (const [i, { plan }] of expanded.floors.entries()) {
        const p = floorPlan(plan)
        assert.deepEqual(p.seats, base.floors[i].plan.stations)
        assert.deepEqual(p.table, [bayCentre(width), p.depth / 2 - 0.52])
        if (p.seats.length < 2) continue
        for (let first = 0; first < p.seats.length; first++) {
          for (const kind of ['review', 'coffee', 'lift', 'read', 'visit']) {
            const story = choreography(p, kind, first, (first + 1) % p.seats.length)
            for (const route of story.routes.filter(Boolean)) {
              for (let j = 1; j < route.points.length; j++)
                assert.ok(clear(route.points[j - 1], route.points[j], p.blocks))
            }
          }
        }
      }
    }
  }
})

test('the first visit summarizes only known providers, linked folder availability and returnable chats', () => {
  assert.deepEqual(arrivalSummary(null), { providers: [], connected: 0, missing: 0, available: false })
  const seen = arrivalSummary({
    installed: ['claude', 'constructor', 'codex'],
    workspaces: [{ path: 'private' }, { missing: true }],
    rows: [{ state: 'closed' }],
    recent: [{ missing: true }],
  })
  assert.deepEqual(seen, { providers: ['Claude Code', 'Codex'], connected: 1, missing: 1, available: false })
  assert.equal(arrivalSummary({ recent: [{ id: 'a' }] }).available, true)
})
