import test from 'node:test'
import assert from 'node:assert/strict'
import { preferredDesks } from '../public/preferred-desks.js'
import { saveAssignments } from '../public/desk-assignments.js'
import { filterPrefs } from '../lib/preferences.mjs'
import { buildOffice, transitions } from '../public/work.js'
import { allocate } from '../public/architect.js'
import { roster, dress } from '../public/roster.js'
import { officeSeats } from '../public/board.js'
import { postcardLink, readPostcard } from '../public/postcards.js'
import { createDemo } from '../scripts/pages-api.mjs'

const now = 1_000_000
const id = (n) => n.toString(16).padStart(24, '0')
const tree = id(501),
  other = id(502)
const worker = (n, extra = {}) => ({
  id: id(n),
  host: 'codex',
  name: 'Worker ' + n,
  at: now + n,
  type: 'read',
  linked: true,
  worktree: tree,
  history: [],
  ...extra,
})
const studio = (settings, workers) => buildOffice('test', settings, workers, now)
const current = (n) => worker(n, { linked: undefined, worktree: undefined })

test('preference storage accepts only unique opaque checkout assignments and desk numbers in range', () => {
  const data = {
    current: 1,
    [tree]: 5,
    [other]: 5,
    [id(503)]: 51,
    [id(504)]: 0,
    [id(505)]: '4',
    [id(506)]: 1.1,
    'feature/APP-2': 3,
    'C:/projects/private': 7,
    'Worktree 1': 9,
    constructor: 8,
  }
  const homes = { current: 1, [tree]: 5 }
  assert.deepEqual(preferredDesks(data), homes)
  assert.deepEqual(filterPrefs({ studio: { homes: data } }).studio.homes, homes)
  for (const input of [null, undefined, [], 42, 'sensitive', { label: 'feature' }])
    assert.equal('homes' in filterPrefs({ studio: { homes: input } }).studio, false)
})

test('a fresh parent tries its checkout’s desk, with no active session to hold it open', () => {
  const settings = { homes: { [tree]: 7 } }
  const first = studio(settings, [worker(1)])
  assert.equal(first.assigned[id(1)], 7)
  const empty = studio(first.settings, [worker(1, { type: 'end' })])
  assert.equal(empty.floors.length, 1)
  assert.equal(empty.occupied.size, 0)
  const another = studio(empty.settings, [worker(2, { worktree: other })])
  assert.equal(another.assigned[id(2)], 1)
  const saved = filterPrefs({ studio: another.settings }).studio
  const again = studio(saved, [worker(2, { worktree: other }), worker(3, { worktreeLabel: 'Worktree 10' })])
  assert.equal(again.assigned[id(3)], 7)
  assert.equal(again.assigned[id(1)], undefined)
  assert.equal(again.floors.length, 2)
})

test('current preference survives enabling and disabling ticket metadata', () => {
  const settings = { homes: { current: 4 } }
  assert.equal(studio(settings, [current(1)]).assigned[id(1)], 4)
  assert.equal(studio(settings, [worker(1, { linked: undefined, worktree: other })]).assigned[id(1)], 4)
  assert.equal(studio(settings, [worker(1)]).assigned[id(1)], 1)
})

test('a preference never displaces manual pins, numbered seats, existing workers or reserved review chairs', () => {
  const pinned = worker(1, { type: 'end' })
  const incoming = worker(2, { type: 'waiting' })
  const previous = worker(3, { worktree: other })
  const seat = worker(4, { worktree: other, seat: 6 })
  const settings = {
    pins: { 5: pinned.id },
    homes: { [tree]: 5 },
    assigned: { [previous.id]: 7 },
    reviewSeat: 8,
  }
  const x = studio(settings, [pinned, incoming, previous, seat])
  assert.equal(x.assigned[pinned.id], 5)
  assert.equal(x.assigned[seat.id], 6)
  assert.equal(x.assigned[previous.id], 7)
  assert.equal(x.occupied.has(8), false)
  assert.equal(x.occupied.get(x.assigned[incoming.id]).type, 'waiting')
  assert.equal(x.assigned[incoming.id], 1)
  assert.equal(studio({ homes: { [tree]: 5 } }, [worker(1, { seat: 2 })]).assigned[id(1)], 2)
  const review = studio({ reviewSeat: 5, homes: { [tree]: 5 } }, [incoming])
  assert.equal(review.occupied.has(5), false)
  assert.equal(review.assigned[incoming.id], 6)
})

test('two exact homes precede spillover and every session stays put across reordered signals', () => {
  const first = worker(1)
  const second = worker(2)
  const third = worker(3, { worktree: other })
  const settings = { homes: { [tree]: 6, [other]: 5 } }
  const x = studio(settings, [first, second, third])
  assert.deepEqual(x.assigned, { [id(1)]: 6, [id(2)]: 7, [id(3)]: 5 })
  const next = studio(x.settings, [third, { ...second, at: now - 200, type: 'waiting' }, first])
  assert.deepEqual(next.assigned, x.assigned)
  const left = studio(next.settings, [second, third])
  assert.equal(left.assigned[second.id], 7)
  const returned = studio(left.settings, [third, second, worker(4)])
  assert.equal(returned.assigned[second.id], 7)
  assert.equal(returned.assigned[id(4)], 6)
})

test('teammates stay near their own lead even when the checkout has another preferred floor', () => {
  const parent = worker(1, { seat: 6 })
  const child = worker(2, { parent: parent.id, teammate: true, history: [{ type: 'start', at: now }] })
  const x = studio({ homes: { [tree]: 3 } }, [child, parent])
  assert.equal(x.assigned[child.id], 5)
  const [scene] = transitions([parent], [parent, child], [], [], now)
  assert.equal(scene.kind, 'brief')
  assert.equal(scene.from, parent.id)
  assert.equal(scene.to, child.id)
  // A subagent never takes a desk or walks over to its lead.
  const helper = { ...child, teammate: undefined }
  assert.equal(studio({ homes: { [tree]: 3 } }, [helper, parent]).assigned[helper.id], undefined)
  assert.deepEqual(transitions([parent], [parent, helper], [], [], now), [])
  assert.equal(transitions([], [worker(4), worker(5)], [], [], now).length, 0)
})

test('a new session may reuse a character and desk but cannot inherit status, a host seat or an attributed board note', () => {
  const settings = {
    homes: { [tree]: 7 },
    cast: { [tree + ':codex1']: { name: 'Hazel', role: 'Editor', sprite: 3, knit: 'Rosehip' } },
  }
  const prefs = filterPrefs({ studio: settings })
  const events = ['waiting', 'end', 'read'].map((type, i) => ({
    id: id(i + 500),
    session: id(i === 2 ? 2 : 1),
    at: now - 500 + i,
    host: 'codex',
    linked: true,
    worktree: tree,
    type,
  }))
  const rows = roster(events, prefs, now)
  const office = dress(studio(prefs.studio, rows))
  const person = office.occupied.get(7)
  assert.equal(person.id, id(2))
  assert.equal(person.name, 'Hazel')
  assert.equal(person.knit, 'Rosehip')
  assert.equal(person.type, 'read')
  assert.equal(person.seat, undefined)
  assert.equal(person.history.length, 1)
  assert.equal(officeSeats(office).resolve({ worktree: tree, seat: 7, at: now }).person, undefined)
})

test('building at full load never hides a waiting desk or evicts a continuing worker', () => {
  const people = Array.from({ length: 58 }, (_, i) => worker(i + 1, { type: 'waiting' }))
  const settings = { homes: { [tree]: 50 }, reviewSeat: 1 }
  const first = studio(settings, people)
  assert.equal(first.occupied.size, people.length)
  assert.equal(first.occupied.has(1), false)
  assert.deepEqual(studio(first.settings, people.reverse()).assigned, first.assigned)
})

test('saving a preferred desk alone preserves existing seating, styling and offline pins', () => {
  const initial = studio({ pins: { 3: id(19), 7: id(99) }, cast: { codex1: { name: 'A' } } }, [worker(1)])
  const settings = saveAssignments(
    initial.settings,
    [
      [1, ''],
      [2, ''],
      [3, id(19)],
    ],
    [worker(1)],
    { [tree]: 4 },
  )
  assert.deepEqual(settings.pins, { 3: id(19), 7: id(99) })
  assert.deepEqual(settings.cast, initial.settings.cast)
  assert.deepEqual(studio(settings, [worker(1)]).assigned, initial.assigned)
  const cleared = saveAssignments(settings, [[3, '']], [worker(1)], {})
  assert.equal(cleared.homes, undefined)
  assert.deepEqual(cleared.pins, { 7: id(99) })
  assert.notEqual(settings.pins, cleared.pins)
  assert.throws(() => saveAssignments(settings, [[1, id(99)]], [], {}), /session left/)
  assert.throws(
    () =>
      saveAssignments(
        settings,
        [
          [1, id(1)],
          [2, id(1)],
        ],
        [worker(1)],
        {},
      ),
    /one desk/,
  )
  assert.throws(
    () => saveAssignments(settings, [], [], { [tree]: 2, [other]: 2 }),
    /different preferred desk/,
  )
})

test('absent preferences preserve the original fallback order and host collision winner', () => {
  const a = worker(1, { seat: 1 }),
    b = worker(2, { seat: 1 }),
    c = worker(3)
  const before = allocate([a, b, c], { [id(2)]: 1 }, 4, now)
  assert.equal(before.assigned[b.id], 1)
  assert.deepEqual(before, allocate([a, b, c], { [id(2)]: 1 }, 4, now, {}, undefined, {}))
  assert.deepEqual(before, allocate([a, b, c], { [id(2)]: 1 }, 4, now, {}, undefined, { [other]: 4 }))
})

test('a postcard and fictional morning never convey a saved preference or override explicit seats', async () => {
  const light = { region: 'cascadia', season: 'Spring', minute: 740, sky: 'partly' }
  const layout = {
    width: 13,
    depth: 11,
    deskShift: 0,
    roles: ['intake', 'review'],
    garden: true,
    glass: true,
  }
  const homes = { [tree]: 5, current: 7 }
  const publicLink = postcardLink(layout, light)
  assert.equal(postcardLink({ ...layout, homes }, light), publicLink)
  assert.equal(readPostcard(publicLink).plan.homes, undefined)
  const demo = await createDemo(undefined, true, true)
  const { events } = await (await demo('api/activity')).json()
  const people = roster(events, {}, now)
  const office = studio({ homes }, people)
  for (const p of people) assert.equal(office.assigned[p.id], p.seat)
})
