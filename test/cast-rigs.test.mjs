import assert from 'node:assert/strict'
import test from 'node:test'
import { castRigs } from '../public/cast-rigs.js'
import { names } from '../public/core.js'
import { applyPresence } from '../public/contracts-presence.js'
import { departments } from '../public/hq-visit.js'
import { conversationWorker, dress, roster } from '../public/roster.js'
import { dressedLook, namedLook } from '../public/wardrobe.js'
import { suggestTeam } from '../public/team-planner.js'
import { buildOffice } from '../public/work.js'

function seats(rows, cast) {
  const settings = { cast, pins: Object.fromEntries(rows.map(({ session }, i) => [i + 1, session])) }
  const sessions = roster(
    applyPresence([], rows, []), { studio: settings }, 100, [], id => rows.find(row => row.session === id),
  )
  return dress(buildOffice('project', settings, sessions, 100)).floors[0]
}
const row = (name, n) => ({
  name, session: n.toString(16).padEnd(24, '0'), provider: 'codex',
  id: n.toString(16).padStart(24, '0'), tree: null, at: 100, state: 'starting',
})

test('known names wear the same look at HQ, on first arrival and after resume', () => {
  for (const { host, look } of departments) assert.equal(namedLook(host), look)
  for (const name of names) assert.ok(Number.isInteger(namedLook(name)))
  const fresh = row('Maya', 3)
  assert.equal(seats([fresh]).plan.looks[0], 0)
  const resumed = { ...row('MAYA', 5), character: 'b'.repeat(24), state: 'idle' }
  const other = row('Maya', 7)
  const cast = { [conversationWorker(resumed)]: { name: 'Maya', sprite: 5, knit: 'Rosehip' } }
  assert.deepEqual(seats([other, resumed]).plan.looks, [0, 0])
  assert.deepEqual(seats([other, resumed], cast).plan.looks, [0, dressedLook(5, 'Rosehip')])
  assert.equal(seats([other, resumed], cast).people[0].worker, undefined)
})

test('a four-person automatic team keeps Maya at desk four in her HQ sweater', () => {
  const team = suggestTeam(
    { goal: 'Check the feature', size: 4 }, null,
    { trees: [], folder: 'example', occupied: new Map() }, { installed: ['codex'], rows: [] },
  )
  const room = seats(team.members.map(({ name }, i) => row(name, i + 1)))
  assert.equal(room.people[3].name, 'Maya')
  assert.deepEqual(room.plan.looks, [dressedLook(0, 'Sage'), 1, 3, 0])
})

test('the floor, lift and same-face guest have independent rigs, reused between visits', () => {
  const create = face => ({ face, wear(look) { this.look = look } })
  const stage = castRigs(create, [create(0)])
  const lift = castRigs(create)
  const looks = [0, dressedLook(0, 'Sage'), 0]
  const actors = stage(looks)
  assert.equal(new Set([...actors, ...lift(looks)]).size, 6)
  assert.deepEqual(actors.map(a => a.look), looks)
  stage([...looks].reverse())
  actors.forEach((actor, i) => assert.equal(stage(looks)[i], actor))
})
