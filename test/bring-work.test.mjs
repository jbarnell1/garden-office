import assert from 'node:assert/strict'
import test from 'node:test'
import { deskRoom, seatChosen, taskLabel } from '../public/contracts-bring.js'
import { workFolders } from '../public/bring-work.js'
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
