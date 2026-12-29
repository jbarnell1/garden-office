import test from 'node:test'
import assert from 'node:assert/strict'
import { activity } from '../public/core.js'
import { crewCount, crewDetail, crewRequest, gatherCrews, isSubagent, withLeads } from '../public/crew.js'
import { deskMarks } from '../public/desk-marks.js'
import { returnStory } from '../public/return-story.js'
import { roster } from '../public/roster.js'
import { buildOffice, transitions } from '../public/work.js'

const now = 1700000000000
const lead = '00000001aa'
let serial = 0
const signal = (type, agent, ago = 1000, extra = {}) => ({
  id: 'e' + serial++,
  session: lead,
  host: 'claude',
  type,
  at: now - ago,
  ...(agent && { agent, parent: lead }),
  ...extra,
})
const helper = (i) => (i + 16).toString(16).padStart(10, '0')
const people = (events, at = now) => gatherCrews(roster(events, {}, at), at)
const boss = (rows) => rows.find((p) => p.id === lead)

test('fifteen helpers leave the room as it was and appear as one count', () => {
  const alone = people([signal('write')])
  const events = [
    signal('write', undefined, 9000),
    ...Array.from({ length: 15 }, (_, i) => signal(i < 12 ? 'read' : 'test', helper(i))),
  ]
  const rows = people(events)
  const before = buildOffice('A', {}, alone, now)
  const office = buildOffice('A', before.settings, rows, now)
  assert.equal(office.floors.length, before.floors.length)
  assert.deepEqual([...office.occupied.values()].map((p) => p.id), [lead])
  assert.deepEqual(office.floors[0].plan, before.floors[0].plan)
  assert.equal(crewCount(boss(rows).crew), '15 helpers')
  assert.equal(crewDetail(boss(rows).crew, activity), '12 reading · 3 testing')
  assert.deepEqual(transitions(alone, rows, [], [], now), [])
  // The names and faces of the people at desks stay with those people.
  assert.equal(boss(rows).name, alone[0].name)
  assert.equal(new Set(rows.map((p) => p.name)).size, 16)
  assert.ok(rows.filter(isSubagent).every((p) => /^Helper \d+$/.test(p.name) && !p.worker))
  // A new session still gets the next desk.
  const next = people([...events, { ...signal('start'), session: '00000002bb' }])
  assert.equal(buildOffice('A', office.settings, next, now).assigned['00000002bb'], 2)
})

test('a helper asks through its lead, who asks once and then carries on', () => {
  const events = [
    signal('write', undefined, 9000),
    signal('waiting', helper(1), 3000, { request: 'question' }),
    signal('waiting', helper(2), 2000, { request: 'permission' }),
    signal('read', helper(3)),
  ]
  const rows = people(events)
  const p = boss(rows)
  assert.equal(p.type, 'waiting')
  assert.deepEqual(p.own, { type: 'write', at: now - 9000 })
  assert.equal(p.at, now - 2000)
  assert.equal(crewRequest(p), 'Helper needs approval')
  assert.equal(crewDetail(p.crew, activity), '2 need you · 1 reading')
  const office = buildOffice('A', {}, rows, now)
  const { needs } = returnStory({ events, sessions: rows, office, now })
  assert.equal(needs.length, 1)
  assert.deepEqual([needs[0].personId, needs[0].kind, needs[0].seat], [lead, 'permission', 1])
  assert.equal(needs[0].ids.length, 2)
  // An answer to every helper returns the lead to its own work.
  const later = people([...events, signal('read', helper(1), 500), signal('read', helper(2), 500)])
  assert.equal(boss(later).type, 'write')
  assert.equal(boss(later).own, undefined)
  // The lead's own request is still its own.
  assert.equal(crewRequest(boss(people([...events, signal('waiting', undefined, 100)]))), '')
})

test('a quiet lead keeps their desk while helpers work and after they finish', () => {
  const quiet = 7 * 60000
  for (const [type, shown] of [['read', 'working'], ['idle', 'idle']]) {
    const events = [signal(type, undefined, quiet), signal('start', helper(1), quiet), signal('read', helper(1))]
    const rows = people(events)
    assert.equal(boss(rows).type, shown)
    assert.equal(buildOffice('A', {}, rows, now).occupied.get(1)?.id, lead)
    const done = people([...events, signal('end', helper(1), 0)])
    assert.equal(boss(done).crew, undefined)
    assert.equal(buildOffice('A', {}, done, now).occupied.get(1)?.id, lead)
  }
})

test('a lead pushed out of the bounded log is still there while a helper works', () => {
  const working = [signal('read', helper(1), 2000, { seat: 3 }), signal('test', helper(1), 1000, { seat: 3 })]
  const rows = people(working)
  assert.equal(boss(rows).crew.count, 1)
  assert.equal(buildOffice('A', {}, rows, now).occupied.get(3)?.id, lead)
  // Nothing is assumed about a session whose helpers have all finished.
  const finished = [...working, signal('end', helper(1), 0)]
  assert.equal(withLeads(finished), finished)
  assert.equal(boss(people(finished)), undefined)
})

test('an old helper request goes once its lead has finished a turn without it', () => {
  const minutes = 60000
  const ask = signal('waiting', helper(1), 20 * minutes)
  assert.equal(boss(people([signal('write', undefined, 21 * minutes), ask])).type, 'waiting')
  const moved = people([ask, signal('idle', undefined, 15 * minutes), signal('write')])
  assert.equal(boss(moved).type, 'write')
  assert.equal(boss(moved).crew, undefined)
  // A helper left running behind a finished turn gets the usual five minutes.
  assert.equal(boss(people([signal('waiting', helper(1), 2 * minutes), signal('idle')])).type, 'waiting')
})

test('someone waiting all morning keeps their desk and their name', () => {
  const minutes = 60000
  const ask = signal('waiting', undefined, 200 * minutes)
  const before = people([ask], now - 199 * minutes)
  const rows = people([ask, { ...signal('write'), session: '00000002bb' }])
  assert.equal(boss(rows).name, before[0].name)
  assert.notEqual(rows.find((p) => p.id !== lead).name, before[0].name)
  const office = buildOffice('A', {}, before, now - 199 * minutes)
  assert.equal(buildOffice('A', office.settings, rows, now).assigned[lead], office.assigned[lead])
})

test('an ended lead takes its helpers along, and another host never lends a count', () => {
  const rows = people([signal('write', undefined, 3000), signal('read', helper(1), 2000), signal('end')])
  assert.equal(boss(rows).crew, undefined)
  const mixed = people([signal('write'), signal('read', helper(1), 1000, { host: 'codex' })])
  assert.equal(boss(mixed).crew, undefined)
})

test('a helper request and its answer never look like the lead finishing', () => {
  const marks = deskMarks()
  const see = (events) =>
    marks.update({ people: people(events), rowOf: () => {}, notes: [], owner: () => ({}), now })
  const events = [signal('write', undefined, 9000), signal('read', helper(1), 8000)]
  see(events)
  events.push(signal('idle', undefined, 7000))
  see(events)
  assert.deepEqual(marks.get(lead), { lamp: 'stopped' })
  marks.seen(lead)
  events.push(signal('waiting', helper(1), 5000))
  see(events)
  events.push(signal('read', helper(1), 4000))
  assert.deepEqual(see(events), [])
  assert.equal(marks.get(lead), undefined)
})
