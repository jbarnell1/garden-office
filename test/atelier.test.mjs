import { test } from 'node:test'
import assert from 'node:assert/strict'
import { floorPlan, dist, sequence, clear } from '../public/blocking.js'
import { allocate, deskHours, generate, dimensions, choreography, sampleRoles } from '../public/architect.js'
import { buildOffice, combine, exchange, transitions, recap } from '../public/work.js'
import { filterPrefs } from '../lib/preferences.mjs'

const now = 500000
function worker(n, extra = {}) {
  return {
    id: String(n).padStart(24, '0'),
    name: 'Person ' + n,
    host: 'claude',
    type: 'working',
    at: now,
    history: [{ type: 'start', at: now - 200 }],
    ...extra,
  }
}
test('the moving body rolls through each transfer at normal and half speed', () => {
  const clip = sequence(floorPlan(), 'visit')
  for (const speed of [1, 0.5]) {
    const dt = speed / 60
    let overlap = 0,
      transfers = 0,
      previous
    for (let t = 3; t < 2.45 + clip.routes[0].duration - 0.55; t += dt) {
      const pose = clip.sample(t).actors[0]
      if (previous) assert.ok(dist(previous.position, pose.position) > dt * 0.88)
      const both = pose.feet.every((f) => f.lift < 1e-6)
      if (both) {
        if (!overlap) transfers++
        overlap += dt
        assert.ok(overlap <= 0.026 + dt)
        assert.ok(pose.feet.some((f) => f.pitch > 0.51))
      } else overlap = 0
      previous = pose
    }
    assert.ok(transfers >= 6)
  }
})
test('adding sessions preserves desk coordinates and frees finished or idle seats', () => {
  const team = Array.from({ length: 5 }, (_, i) => worker(i + 1))
  const a = buildOffice('A', {}, team.slice(0, 2), now)
  const b = buildOffice('A', a.settings, team, now)
  assert.equal(b.floors.length, 2)
  assert.deepEqual(b.floors[0].plan.stations.slice(0, 2), a.floors[0].plan.stations)
  const c = buildOffice(
    'A',
    b.settings,
    [...team.slice(0, 3), worker(4, { type: 'idle', at: now - deskHours }), worker(5, { type: 'end' })],
    now,
  )
  assert.equal(c.floors.length, 1)
  assert.equal(c.occupied.size, 3)
  // An open session between messages is still here, however quiet it is.
  for (const type of ['idle', 'stale']) {
    const resting = [...team.slice(0, 3), worker(4, { type, at: now - 3 * 3600000 })]
    assert.equal(buildOffice('A', b.settings, resting, now).occupied.get(4).id, team[3].id)
  }
  const handled = worker(4, { type: 'stale', at: now - 600000, handled: true })
  assert.equal(buildOffice('A', b.settings, [...team.slice(0, 3), handled], now).occupied.size, 3)
  // Hosts that never say goodbye can't fill the building with floors.
  const runs = Array.from({ length: 30 }, (_, i) => worker(i + 10, { type: 'idle', at: now - 200000 - i * 1000 }))
  const many = buildOffice('A', {}, [...team, ...runs], now)
  assert.equal(many.occupied.size, 17)
  assert.ok(Object.hasOwn(many.assigned, runs[11].id) && !Object.hasOwn(many.assigned, runs[12].id))
  assert.deepEqual(buildOffice('A', filterPrefs({ studio: b.settings }).studio, team, now).floors, b.floors)
  assert.notDeepEqual(buildOffice('B', {}, team, now).floors, b.floors)
  const child = worker(9, { parent: team[4].id })
  const linked = allocate([team[4], child], b.assigned, 4, now)
  assert.equal(linked.assigned[child.id], 6)
  assert.equal(
    allocate([team[0], worker(2, { seat: 1 })], {}, 4, now, { 1: team[0].id }).occupied.get(1).id,
    team[0].id,
  )
})
test('30 size and role combinations keep walking routes clear, including the lift and visiting guests', () => {
  let checks = 0
  for (let size = 2; size <= 6; size++) {
    for (let level = 0; level < 6; level++) {
      const roles = sampleRoles.map((_, i) => sampleRoles[(i + level) % sampleRoles.length]).slice(0, size)
      const config = {
        ...dimensions('building', level, size),
        deskShift: level % 2 ? 0.28 : -0.28,
        glass: true,
      }
      const layout = generate('building', level, roles, config)
      const plan = floorPlan(layout)
      assert.equal(new Set(layout.bays).size, size)
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++)
          if (i !== j) {
            for (const kind of ['visit', 'board', 'review', 'coffee', 'read', 'lift', 'brief']) {
              const guest = kind === 'brief'
              const clip = choreography(plan, kind, guest ? size : i, j)
              for (const route of clip.routes.filter(Boolean)) {
                for (let k = 1; k < route.points.length; k++)
                  assert.ok(clear(route.points[k - 1], route.points[k], plan.blocks))
              }
              const frame = clip.sample(clip.chapters[2] + 1)
              assert.equal(frame.actors.length, size + Number(guest))
              if (kind === 'read') assert.equal(frame.actors[i].reading, 1)
              if (kind === 'lift') assert.deepEqual(frame.actors[i].position, plan.lift)
              if (kind === 'board' || kind === 'review') {
                for (let t = 2.45; t < clip.chapters[2]; t += 0.1) {
                  const actors = clip.sample(t).actors
                  assert.ok(dist(actors[i].position, actors[j].position) > 0.5)
                }
              }
              checks++
            }
          }
      }
    }
  }
  assert.equal(checks, 2940)
})
test('receipts are immediate, brief exchanges coalesce and inter-floor visits require a choice', () => {
  const parent = worker(1, { seat: 1 }),
    child = worker(2, { parent: parent.id, teammate: true }),
    remote = worker(3, { seat: 5 })
  const team = [parent, child, remote]
  const office = buildOffice('project', {}, team, now)
  const [brief] = transitions([parent], team, [], [], now)
  const [delivery] = transitions(team, [parent, { ...child, type: 'end' }], [], [], now + 500)
  assert.equal(brief.kind, 'brief')
  const [fast] = transitions([parent], [parent, { ...child, type: 'end' }], [], [], now)
  const receipt = exchange(buildOffice('project', {}, [parent], now), fast, now)
  assert.equal(receipt.finishedBetweenPolls, child.name)
  assert.deepEqual(combine([], receipt, now), [])
  const queue = combine([], exchange(office, brief, now), now)
  assert.ok(queue[0].ready > now)
  assert.deepEqual(combine(queue, exchange(office, delivery, now), now + 500), [])
  const note = { id: 'a', seat: 1, to: 5, kind: 'review', at: now, text: 'Check the layout.' }
  const [scene] = transitions(team, team, [note], [], now)
  const cross = exchange(office, scene, now)
  assert.equal(cross.b.level, 1)
  assert.equal(cross.b.name, remote.name)
  assert.deepEqual(combine([], cross, now), [])
  assert.equal(recap(office, [note], false)[0].text, note.text)
  assert.deepEqual(transitions(team, team, [note], [note], now), [])
  assert.deepEqual(combine([], { kind: 'visit', from: parent.id, to: child.id }, now), [])
})
