import assert from 'node:assert/strict'
import test from 'node:test'
import { awayDesks, deskRoom, seatChosen, taskLabel, withoutDesk } from '../public/contracts-bring.js'
import { workFolders } from '../public/bring-work.js'
import { lately } from '../public/desk-invitation.js'
import { buildOffice } from '../public/work.js'
import { conversationLimits, validName, validTopic } from '../public/contracts-conversation.js'

const names = ['Ivy', 'Theo', 'June']
const pick = (n, extra) => ({ key: 'k' + n, provider: 'claude', tree: null, id: 'id' + n, title: 'Chat ' + n, ...extra })

test('a title becomes a short, readable task label and an untitled chat uses its branch', () => {
  assert.equal(taskLabel('  Calendar\noverlap '), 'Calendar overlap')
  assert.equal(taskLabel('', 'fix/seed-dates'), 'fix/seed-dates')
  assert.equal(taskLabel(), '')
  assert.equal(taskLabel('Safe\u202elabel'), 'Safe label')
  const long = taskLabel('Import the planting dates from the old spreadsheet and check every region against them')
  assert.ok(long.endsWith('…') && !long.includes('against'))
  for (const text of [long, taskLabel('x'.repeat(200)), taskLabel('🌱'.repeat(80))]) {
    assert.ok(validTopic(text), text)
    assert.ok(text.length <= conversationLimits.topic)
  }
})

test('each chosen chat gets its own free desk and person', () => {
  const catalog = {
    rows: [
      { seat: 2, name: 'Theo', state: 'idle' },
      { seat: 3, name: 'Gone', state: 'closed' },
    ],
    recent: [{ seat: 4, name: 'June' }],
  }
  const occupied = new Map([[1, { name: 'Ivy' }]])
  const plan = seatChosen({ picks: [1, 2, 3, 4].map((n) => pick(n)), catalog, occupied, names })
  assert.deepEqual(plan.map((p) => p.seat), [3, 5, 6, 7])
  const people = plan.map((p) => p.name)
  assert.equal(new Set(people).size, 4)
  assert.ok(people.every(validName))
  assert.ok(!people.some((name) => names.includes(name)))
  assert.deepEqual(plan.map((p) => p.topic), ['Chat 1', 'Chat 2', 'Chat 3', 'Chat 4'])
})

test('a full office or Recent list never pushes out a saved link', () => {
  const recent = Array.from({ length: conversationLimits.recent - 1 }, (_, i) => ({ seat: 1, name: 'P' + i }))
  const catalog = { rows: [], recent }
  assert.equal(deskRoom(catalog), 1)
  assert.equal(seatChosen({ picks: [pick(1), pick(2)], catalog, names }).length, 1)
  assert.equal(deskRoom({ rows: [], recent: [...recent, recent[0]] }), 0)
  assert.equal(deskRoom({ rows: [], recent: [], historyUnavailable: true }), 0)
  const occupied = new Map(Array.from({ length: conversationLimits.seats }, (_, i) => [i + 1, {}]))
  assert.equal(deskRoom({ rows: [], recent: [] }, occupied), 0)
})

test('the office lists its own checkouts and added folders, and tells namesakes apart', () => {
  const catalog = {
    workspaces: [
      { id: 'a', label: 'api', path: '/one/api', missing: false, remembered: true },
      { id: 'b', label: 'api', path: '/two/api', missing: true, remembered: false },
      { id: 'c', label: 'web', path: '/web', missing: false, remembered: true },
    ],
  }
  assert.deepEqual(
    workFolders({ trees: [], folder: 'Orchard' }, catalog).map((f) => [f.id, f.title, f.missing]),
    [
      [null, 'Orchard', false],
      ['a', '/one/api', false],
      ['b', '/two/api', true],
      ['c', 'web', false],
    ],
  )
  const trees = [
    { id: 'x', label: 'main', current: true },
    { id: 'y', label: 'fix', missing: true },
  ]
  assert.deepEqual(
    workFolders({ trees, folder: 'Orchard' }, {}).map((f) => [f.id, f.missing]),
    [
      [null, false],
      ['y', true],
    ],
  )
})

test('an away person keeps their desk until someone is really there', () => {
  const card = (id, seat, at, extra) => ({ id, seat, at, name: 'Desk ' + id, ...extra })
  const catalog = {
    rows: [{ id: 'live', seat: 3, state: 'idle' }, { id: 'done', seat: 5, state: 'closed' }],
    recent: [
      card('a', 1, 10),
      card('newer', 1, 20),
      card('b', 2, 30),
      card('c', 3, 40),
      card('open', 4, 50, { open: 'live' }),
      card('d', 5, 60),
      card('bad', 0, 70),
    ],
  }
  const away = awayDesks(catalog, new Map([[2, { name: 'Observed' }]]))
  assert.deepEqual([...away].map(([seat, r]) => [seat, r.id]).sort(), [[1, 'newer'], [5, 'd']])
  // Nobody is lost. Everyone without a visible desk can be offered another.
  assert.deepEqual(withoutDesk(catalog, away).map((r) => r.id), ['bad', 'c', 'b', 'a'])
  assert.equal(awayDesks(undefined).size, 0)
  assert.deepEqual(withoutDesk(undefined, new Map()), [])
})

test('an invited chat takes the exact desk, never one with somebody at it', () => {
  const catalog = { rows: [], recent: [{ seat: 1, name: 'Ivy' }] }
  const seated = (at, occupied) => seatChosen({ picks: [pick(1)], catalog, occupied, names, at })[0].seat
  assert.equal(seated(6), 6)
  assert.equal(seated(1), 1)
  assert.equal(seated(6, new Map([[6, { name: 'June' }]])), 2)
  for (const at of [0, 1.5, '6', conversationLimits.seats + 1]) assert.equal(seated(at), 2)
})

test('saved desks open their floor and stay clear for the people who are away', () => {
  const now = Date.now()
  const worker = { id: 'aa', session: 'aa', host: 'claude', type: 'read', at: now }
  const office = buildOffice('garden', {}, [worker], now, false, [1, 2, 9])
  assert.equal(office.assigned.aa, 3)
  assert.equal(office.floors.length, 3)
  assert.ok(office.floors[2].people.length)
  // Only real people count as seated, and nobody already seated is moved.
  assert.equal(office.occupied.size, 1)
  assert.equal(buildOffice('garden', { assigned: { aa: 1 } }, [worker], now, false, [1]).assigned.aa, 1)
})

test('a chat says when it was last used in the fewest words', () => {
  const now = new Date(2026, 5, 18, 9, 0).getTime()
  assert.equal(lately(undefined, now), '')
  assert.equal(lately(new Date(2026, 5, 17, 23, 50).getTime(), now), 'Yesterday')
  assert.match(lately(new Date(2026, 5, 18, 0, 10).getTime(), now), /10/)
  assert.doesNotMatch(lately(new Date(2026, 5, 14, 9, 0).getTime(), now), /\d/)
  assert.match(lately(new Date(2026, 4, 2, 9, 0).getTime(), now), /2/)
})
