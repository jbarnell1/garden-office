import test from 'node:test'
import assert from 'node:assert/strict'
import { observe } from '../public/core.js'
import { buildOffice } from '../public/work.js'
import { copyBriefing, returnStory } from '../public/return-story.js'

const now = 1_800_000_000_000
const minute = 60_000
const hour = 60 * minute
const event = (id, type, age, fields = {}) => ({
  id,
  type,
  at: now - age,
  host: 'codex',
  session: 'alice',
  seat: 1,
  ...fields,
})
const report = (id, kind, age, fields = {}) => ({
  id,
  kind,
  at: now - age,
  seat: 1,
  text: 'Note ' + id,
  ...fields,
})
function collect(events = [], notes = [], fields = {}) {
  const sessions = observe(events, now)
  const office = buildOffice('canopy', {}, sessions, now)
  return returnStory({ events, sessions, office, notes, now, ...fields })
}

test('a quiet room stays quiet for a burst of edits, a test invocation and a stopped turn', () => {
  const events = Array.from({ length: 50 }, (_, i) => event('edit-' + i, 'write', 100 - i))
  events.push(event('test', 'test', 20), event('idle', 'idle', 10))
  const story = collect(events, [], { awaySince: now - hour })
  assert.deepEqual(story.moments, [])
  assert.deepEqual(story.needs, [])
  assert.equal(story.invited, false)
  assert.equal(story.partial, false)
})

test('current requests outrank stories and remain live after a review until host activity resumes', () => {
  const approval = event('decision', 'waiting', minute, { request: 'permission', seat: 6 })
  const question = event('ask', 'waiting', 1000, { request: 'question', session: 'other' })
  const events = [approval, question]
  const notes = [report('ready', 'ready', 500, { seat: 6 })]
  const reviewed = { ids: ['decision', 'ready'], at: now - 250 }
  const story = collect(events, notes, { reviewed })
  assert.deepEqual(
    story.needs.map((r) => r.id),
    ['decision', 'ask'],
  )
  assert.equal(story.needs[0].level, 1)
  assert.equal(story.needs[0].index, 1)
  assert.equal(story.ready.length, 1)
  assert.equal(story.invited, false)
  const cleared = collect([...events, event('resume', 'read', 100, { seat: 6 })], notes, { reviewed })
  assert.deepEqual(
    cleared.needs.map((r) => r.id),
    ['ask'],
  )
  const offline = collect(events, notes, { offline: true, reviewed })
  assert.deepEqual(offline.needs, [])
  assert.equal(offline.check.length, 2)
  assert.equal(offline.stages.size, 0)
  assert.match(offline.coverage, /unavailable/)
})

test('an overnight absence separates stale questions and live approvals, and never reconstructs missing hours', () => {
  const events = [
    event('gone', 'waiting', 13 * hour),
    event('old', 'waiting', 6 * hour, { request: 'question', session: 'other', seat: 2 }),
    event('upstairs', 'waiting', 2 * minute, { request: 'permission', seat: 6 }),
  ]
  const notes = [report('expired', 'ready', 13 * hour), report('held', 'blocked', 1 * hour, { seat: 3 })]
  const story = collect(events, notes, { awaySince: now - 14 * hour })
  assert.equal(story.partial, true)
  assert.match(story.coverage, /missing/)
  assert.equal(story.oldest, now - 6 * hour)
  assert.deepEqual(
    story.needs.map((r) => r.id),
    ['upstairs'],
  )
  assert.equal(story.check[0].stale, true)
  assert.equal(story.check[0].id, 'old')
  assert.deepEqual(story.ready, [])
  assert.equal(story.blocked[0].name, 'Desk 3')
  assert.deepEqual(story.moments, [])
  assert.equal(story.invited, false)
})

test('an empty first visit, an expired visit and each count cap have distinct coverage signals', () => {
  const first = collect()
  assert.equal(first.partial, false)
  assert.equal(first.oldest, 0)
  assert.match(first.coverage, /No recent history/)
  const expired = collect([], [], { awaySince: now - 14 * hour })
  assert.equal(expired.partial, true)
  assert.match(expired.coverage, /No recent history/)
  const events = Array.from({ length: 600 }, (_, i) => event(i, 'read', 600 - i))
  const notes = Array.from({ length: 120 }, (_, i) => report('n' + i, 'status', 120 - i))
  assert.equal(collect(events).partial, true)
  assert.equal(collect([], notes).partial, true)
  assert.equal(collect([], notes).moments.length, 1)
})

test('one unavailable worktree or missing board warns about coverage without suppressing a live request', () => {
  const events = [event('approval', 'waiting', 100, { request: 'permission' })]
  for (const story of [
    collect(events, null, { reviewed: null }),
    collect(events, [], { historyGap: true }),
  ]) {
    assert.equal(story.partial, true)
    assert.equal(story.needs[0].id, 'approval')
    assert.equal(story.invited, false)
  }
})

test('one conversation stays in order with up to three captions, distinct IDs and a frozen source', () => {
  const events = [event('start', 'start', 1000), event('other', 'start', 999, { session: 'bob', seat: 6 })]
  const notes = [
    report('status', 'status', 700, { seat: 3 }),
    report('question', 'request', 600, { to: 6 }),
    report('answer', 'reply', 400, { seat: 6, to: 1 }),
    report('answer', 'reply', 399, { seat: 6, to: 1 }),
    report('check', 'checks', 300, { result: 'pass', seat: 4 }),
    report('other', 'status', 200, { seat: 5 }),
  ]
  const fields = { awaySince: now - 10 * minute }
  const story = collect(events, notes, fields)
  assert.deepEqual(
    story.moments.map((r) => r.id),
    ['question', 'answer', 'check'],
  )
  assert.equal(story.moments[0].level, 0)
  assert.equal(story.moments[1].level, 1)
  assert.equal(story.moments[1].name, 'Desk 6')
  assert.equal(story.invited, true)
  const reviewed = { ids: story.moments[0].ids, at: now - 50 }
  const live = collect(events, [...notes, report('new', 'blocked', 10)], { reviewed, ...fields })
  assert.equal(live.blocked[0].id, 'new')
  assert.equal(live.moments[0].id, 'answer')
  notes[2].text = 'Changed later'
  assert.equal(story.moments[1].text, 'Note answer')
  assert.equal(story.blocked.length, 0)
})

test('invitation depends on a real absence or prior review and unreviewed evidence', () => {
  const notes = [report('then', 'status', 8 * minute), report('new', 'ready', 2000, { seat: 3 })]
  const reviewed = { ids: [], at: now - hour }
  assert.equal(collect([], notes).invited, false)
  assert.equal(collect([], notes, { reviewed }).invited, true)
  assert.equal(collect([], notes, { reviewed, offline: true }).invited, false)
  assert.equal(collect([], notes, { reviewed, awaySince: now - 15_000 }).invited, false)
  assert.equal(collect([], notes, { awaySince: now - 6 * minute }).invited, false)
  assert.equal(collect([], notes, { reviewed: { ...reviewed, ids: ['then'] } }).invited, false)
  const story = collect([], notes, { awaySince: now - 10 * minute })
  assert.equal(story.invited, true)
  assert.deepEqual(
    story.moments.map((r) => r.id),
    ['then'],
  )
})

test('helper endings group by parent with no assumption of success, even between polls', () => {
  const events = [
    event('start', 'start', 1000),
    event('a', 'end', 700, { agent: 'a1', parent: 'alice' }),
    event('b', 'end', 600, { agent: 'a2', parent: 'alice' }),
    event('b', 'end', 500, { agent: 'a2', parent: 'alice' }),
  ]
  const story = collect(events)
  assert.equal(story.moments.length, 1)
  assert.equal(story.moments[0].personId, 'alice')
  assert.deepEqual(new Set(story.moments[0].ids), new Set(['a', 'b']))
  assert.match(story.moments[0].text, /2 helpers finished/)
  assert.doesNotMatch(story.moments[0].text, /succeed|pass|accept/i)
  const next = collect(events, [], { reviewed: { at: now, ids: ['a'] } })
  assert.deepEqual(next.moments[0].ids, ['b'])
})

test('a helper finish before a checkout change stays out of the next standup and its source', () => {
  const old = event('before', 'end', 700, { agent: 'a1', parent: 'alice', branchChanged: true })
  const parent = event('current', 'read', 500, { ticket: 'BR-42' })
  const after = event('after', 'end', 400, { agent: 'a2', parent: 'alice', ticket: 'BR-42' })
  const absence = { awaySince: now - 10 * minute }
  const quiet = collect([old, parent], [], absence)
  assert.equal(quiet.invited, false)
  assert.deepEqual(quiet.moments, [])
  const mixed = collect([old, parent, after], [], absence)
  assert.equal(mixed.invited, true)
  assert.deepEqual(mixed.moments[0].ids, ['after'])
  assert.equal(mixed.moments[0].ticket, 'BR-42')
  assert.equal(mixed.moments[0].personId, 'alice')
  for (const events of [[after], [{ ...parent, branchChanged: true }, after]]) {
    const missing = collect(events, [], absence)
    assert.deepEqual(missing.moments[0].ids, ['after'])
    assert.equal(missing.moments[0].personId, undefined)
    assert.equal(missing.moments[0].level, undefined)
  }
})

test('reused seats, ambiguous identities and switched branches cannot inherit old reports', () => {
  const original = event('a', 'start', 5 * minute)
  const replacement = event('b', 'start', 2 * minute, { session: 'bob' })
  const prior = report('old', 'ready', 3 * minute)
  const reused = collect([original, replacement], [prior])
  assert.equal(reused.stages.size, 0)
  assert.deepEqual(reused.ready, [])
  const collision = collect([original, replacement], [report('later', 'ready', 30_000)])
  assert.equal(collision.stages.size, 0)
  assert.equal(collision.ready[0].name, 'Desk 1')
  assert.equal(collision.ready[0].personId, undefined)
  const switched = collect([original], [{ ...prior, branchChanged: true }])
  assert.equal(switched.stages.size, 0)
  assert.deepEqual(switched.ready, [])
  const staleNote = collect([original, replacement], [report('n', 'status', 3 * minute)])
  assert.equal(staleNote.moments[0].personId, undefined)
  assert.equal(staleNote.moments[0].level, undefined)
})

test('rework replaces ready, free text stays unclassified, and two worktrees can report the same seat', () => {
  const a = { worktree: 'A', worktreeLabel: 'Current', ticket: 'GARDEN-12' }
  const b = { worktree: 'B', worktreeLabel: 'Worktree 1', ticket: 'GARDEN-13' }
  const story = collect(
    [event('start', 'start', 1000, a), event('other', 'start', 999, { session: 'bob', ...b })],
    [
      report('first', 'ready', 500, a),
      report('second', 'blocked', 490, b),
      report('third', 'rework', 400, a),
      report('free', 'status', 200, { text: 'All tests passed, ready for review.' }),
    ],
  )
  assert.equal(story.stages.get('alice').kind, 'rework')
  assert.equal(story.stages.get('bob').kind, 'blocked')
  assert.deepEqual(story.ready, [])
  assert.equal(story.blocked[0].ticket, 'GARDEN-13')
  assert.equal(story.blocked[0].worktreeLabel, 'Worktree 1')
  assert.equal(story.moments[0].label, 'Reported rework requested')
  assert.equal(story.moments[1].kind, 'status')
})

test('an explicit ticket can connect the reviewer to a worker only inside the same checkout', () => {
  const ticket = 'GARDEN-12'
  const a = { worktree: 'A', ticket }
  const b = { worktree: 'B', ticket }
  const events = [event('start', 'start', 1000, a), event('other', 'start', 999, { session: 'bob', ...b })]
  const notes = [report('a', 'ready', 700, a), report('b', 'ready', 600, b)]
  const check = report('checks', 'checks', 500, { ...a, seat: 3, result: 'pass' })
  assert.equal(collect(events, [...notes, check]).ready.length, 2)
  const later = report('change', 'rework', 300, { ...a, seat: 3 })
  const story = collect(events, [...notes, check, later])
  assert.deepEqual(
    story.ready.map((row) => row.id),
    ['b'],
  )
  assert.equal(story.stages.has('alice'), false)
  assert.equal(story.stages.get('bob').kind, 'ready')
  assert.equal(story.moments[0].kind, 'rework')
  assert.equal(story.moments[0].personId, undefined)
  const switched = collect(events, [report('previous', 'ready', 200, { ...a, ticket: 'OTHER-1' })])
  assert.equal(switched.ready.length, 0)
})

test('stale and pre-switch requests never surface an outdated ticket', () => {
  const story = collect([
    event('old', 'waiting', 10 * minute, { ticket: 'PREV-12' }),
    event('recent', 'waiting', 100, { ticket: 'PREV-13', branchChanged: true, session: 'bob', seat: 2 }),
  ])
  assert.equal(story.check[0].ticket, undefined)
  assert.equal(story.needs[0].ticket, undefined)
})

test('copy preview contains only labels, sources, ages and a gap warning', () => {
  const story = collect(
    [event('abc', 'waiting', 1, { ticket: 'SECRET-13' })],
    [report('private', 'ready', 2 * hour, { seat: 2, worktree: 'identifier', worktreeLabel: 'private' })],
    { awaySince: now - 14 * hour },
  )
  const text = copyBriefing(
    [
      ...story.needs,
      ...story.ready,
      {
        kind: 'request',
        label: 'Ask desk 99',
        text: 'Sensitive',
        source: 'Private',
        at: now,
      },
    ],
    story,
    now,
  )
  assert.match(text, /Earlier activity may be missing/)
  assert.match(text, /Needs you · Codex/)
  assert.match(text, /Reported ready for review · Desk report · 2h ago/)
  assert.doesNotMatch(text, /SECRET|abc|private|identifier|alice|Ivy|desk [0-9]|sensitive/i)
})
