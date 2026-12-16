import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { recordHook, hookConfig } from '../observer/index.mjs'
import { digest } from '../observer/events.mjs'
import { filterPrefs } from '../lib/preferences.mjs'
import { journal, journalMarkup } from '../public/journal.js'
import { roster, dress } from '../public/roster.js'
import { buildOffice } from '../public/work.js'
const now = Date.now()
function collect(data, ids = [], offline = false, notes = []) {
  const events = data.map(([type, session, agent, extra], i) => ({
    id: digest(i),
    at: now - 500 + i,
    type,
    host: 'claude',
    session,
    ...(agent ? { agent, parent: session } : {}),
    ...extra,
  }))
  const sessions = roster(events, {}, now)
  const office = dress(buildOffice('test', {}, sessions, now))
  const reviewed = { ids }
  const book = journal({ events, sessions, notes, reviewed, office, offline })
  const html = journalMarkup(book, 'all', {
    portraits: [],
    icon: () => '',
    reviewed,
    returnable: new Set(),
    offline,
  })
  return { book, html, sessions, office, events }
}

const checkout = { worktree: 'tree', worktreeLabel: 'Worktree 1' }
const earlier = { ...checkout, branchChanged: true }
const live = { ...checkout, ticket: 'BR-42', model: 'claude-sonnet-4' }
function source(data, select = () => true) {
  const { events, sessions, office } = collect(data)
  const reviewed = { ids: [] }
  const book = journal({ events: events.filter(select), sessions, office, reviewed, notes: [] })
  const html = journalMarkup(book, 'all', {
    reviewed,
    icon: () => '',
    returnable: new Map([['parent', 'new-grant']]),
  })
  return { thread: book.rows[0], html }
}

test('an earlier source cannot borrow the new ticket, model, current request or terminal', () => {
  const { thread, html } = source(
    [
      ['read', 'parent', null, earlier],
      ['end', 'parent', 'helper', earlier],
      ['waiting', 'parent', null, { ...live, request: 'permission' }],
    ],
    (e) => e.branchChanged,
  )
  assert.deepEqual(thread.ids, [digest(0), digest(1)])
  assert.equal(thread.needs, false)
  assert.equal(thread.active, false)
  assert.match(html, /Worktree 1/)
  assert.match(html, /Subagent finished/)
  assert.match(html, /Before checkout change/)
  assert.doesNotMatch(html, /BR-42|claude-sonnet-4|Approval requested|data-return|new-grant|data-visit/)
})

test('mixed history keeps the live destination and separates identical actions across checkout changes', () => {
  const data = [
    ['read', 'parent', null, earlier],
    ['read', 'parent', null, live],
    ['read', 'parent', null, live],
    ['waiting', 'parent', null, { ...live, request: 'question' }],
  ]
  const { thread, html } = source(data)
  assert.deepEqual(
    thread.history.map((h) => h.count),
    [1, 2, 1],
  )
  assert.equal(thread.fresh, 4)
  assert.equal(thread.needs, true)
  assert.match(html, /Before checkout change/)
  for (const result of [html, source(data, (e) => !e.branchChanged).html]) {
    assert.match(result, /BR-42 · Worktree 1/)
    assert.match(result, /Question received/)
    assert.match(result, /data-return="new-grant"/)
    assert.match(result, /data-visit="parent"/)
  }
})

test('current helper evidence stays searchable by checkout and ticket with no parent in the log', () => {
  const helper = ['end', 'parent', 'helper', live]
  const alone = source([helper])
  assert.match(alone.html, /Parent session/)
  const previous = source(
    [['read', 'parent', null, { ...earlier, model: 'claude-opus-4' }], helper],
    (e) => !!e.agent,
  )
  for (const { html } of [alone, previous]) {
    assert.match(html, /BR-42 · Worktree 1/)
    assert.doesNotMatch(html, /data-return|data-visit|Before checkout change|claude-opus-4/)
  }
})

test('an exact still-open request remains visible without offering a pre-switch shortcut', () => {
  const { thread, html } = source([['waiting', 'parent', null, { ...earlier, request: 'permission' }]])
  assert.equal(thread.needs, true)
  assert.match(html, /Approval requested/)
  assert.doesNotMatch(html, /data-return|data-visit/)
})

test('the full journal keeps a between-polls child after the parent trail rolls over and its desk changes hands', () => {
  const { book, html } = collect([
    ['start', 'parent'],
    ['start', 'parent', 'helper'],
    ['write', 'parent', 'helper'],
    ['end', 'parent', 'helper'],
    ...Array(16).fill(['read', 'parent']),
    ['end', 'parent'],
    ['start', 'replacement'],
  ])
  assert.equal(book.rows.length, 2)
  const thread = book.rows.find((r) => r.id === 'parent')
  assert.ok(thread.completed)
  assert.equal(thread.history.find((h) => h.label === 'Reading').count, 16)
  assert.match(html, /Subagent finished/)
  assert.match(html, /Editing/)
  assert.doesNotMatch(html, /data-visit="(parent|helper)"/)
  assert.match(html, /data-visit="replacement"/)
})
test('waiting overrides recency, survives reading and goes quiet offline or on next activity', () => {
  const data = [
    ['waiting', 'wait', null, { request: 'question', seat: 6 }],
    ['write', 'other'],
  ]
  const { book, html } = collect(data, [digest(0)])
  assert.equal(book.needs, 1)
  assert.equal(book.rows[0].id, 'wait')
  assert.equal(book.fresh, 1)
  assert.match(html, /Question received/)
  assert.match(html, /Floor 2 · Desk 6/)
  const offline = collect(data, [], true)
  assert.equal(offline.book.needs, 0)
  assert.doesNotMatch(offline.html, /data-visit/)
  assert.equal(collect([...data, ['working', 'wait']]).book.needs, 0)
})
test('untrusted notes stay separate and worker names never decide routing', () => {
  const { html, book } = collect([['start', 'p']], [], false, [
    { id: digest('note'), at: now, kind: 'deliver', seat: 1, to: 2, text: '<svg onload=alert(1)>' },
  ])
  assert.equal(book.rows.length, 2)
  assert.ok(book.rows[0].completed)
  assert.doesNotMatch(html, /<svg/)
  assert.match(html, /&#60;svg/)
})
test('character preferences span launches, preserve distinct simultaneous roles, and do not merge histories', () => {
  const prefs = filterPrefs({
    studio: {
      cast: {
        codex1: { name: 'Brook', role: 'Reviewer', sprite: 3 },
        seat8: { name: 'May', role: 'QA', sprite: 3 },
        bad: { name: 'bad', role: 'bad', sprite: 99 },
      },
    },
  })
  assert.ok(!prefs.studio.cast.bad)
  const events = [
    ['a', 'start'],
    ['b', 'read'],
    ['a', 'end'],
    ['c', 'start'],
    ['d', 'start', 8],
  ].map(([session, type, seat], i) => ({ session, type, at: now + i, host: 'codex', seat }))
  const rows = roster(events, prefs, now + 6)
  const user = (id) => rows.find((p) => p.id === id)
  assert.equal(user('a').name, user('c').name)
  assert.equal(user('c').name, 'Brook')
  assert.equal(user('c').role, 'Reviewer')
  assert.equal(user('c').history.length, 1)
  assert.equal(user('b').worker, 'codex2')
  assert.equal(user('d').name, 'May')
  const office = dress(buildOffice('test', { pins: { 1: 'd', 2: 'c' } }, rows, now + 6))
  const looks = office.floors[0].plan.looks
  assert.equal(looks.length, new Set(looks).size)
  const moved = dress(buildOffice('test', { pins: { 2: 'd', 1: 'c' } }, rows, now + 6), office)
  assert.equal(moved.floors[0].plan.looks[1], looks[0])
})
test('review snapshots are bounded, scoped, durable and never swallow a racing same-time signal', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'garden-activity-'))
  const old = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  let server = await startServer({ projectPath: home })
  t.after(async () => {
    await server.close()
    if (old === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = old
    await rm(home, { recursive: true, force: true })
  })
  const key = (await hookConfig(home, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const emit = (id) =>
    recordHook(key, 'claude', { session_id: id, hook_event_name: 'SessionStart', cwd: home }, now)
  const read = async () => (await fetch(server.url + 'api/activity')).json()
  const post = (ids, origin = new URL(server.url).origin) =>
    fetch(server.url + 'api/review', {
      method: 'POST',
      headers: { origin, 'x-garden': 'review' },
      body: JSON.stringify(ids),
    })
  await emit('a')
  const snapshot = await read()
  await emit('b')
  const ids = snapshot.events.map((e) => e.id)
  assert.equal((await post(ids, 'http://example.com')).status, 403)
  assert.equal((await post(['bad'])).status, 400)
  assert.equal((await post(Array(721).fill(ids[0]))).status, 400)
  assert.deepEqual((await (await post([...ids, digest('fake')])).json()).ids, ids)
  await server.close()
  server = await startServer({ projectPath: home })
  const { reviewed, events } = await read()
  assert.equal(events.length, 2)
  assert.deepEqual(reviewed.ids, ids)
  await fetch(server.url + 'api/clear', {
    method: 'POST',
    headers: { origin: new URL(server.url).origin, 'x-garden': 'clear' },
  })
  assert.deepEqual((await read()).reviewed.ids, [])
})
test('linked worktrees keep their own character slots and avoid switching desks between polls', () => {
  const id = 'deadbeef'.repeat(3)
  const a = { session: 'base', seat: 2, type: 'read', host: 'codex', at: now }
  const b = { ...a, session: 'peer', worktree: id, linked: true, worktreeLabel: 'Worktree 1', at: now + 1 }
  const cast = {
    seat2: { name: 'Reed', role: 'Writer', sprite: 3 },
    [id + ':seat2']: { name: 'Alice', role: 'Editor', sprite: 5 },
    'bad:seat2': { name: 'Hidden', role: 'Reviewer', sprite: 0 },
  }
  const prefs = filterPrefs({ studio: { cast } })
  assert.equal(Object.keys(prefs.studio.cast).length, 2)
  const first = roster([a, b], prefs, now + 1)
  assert.deepEqual(
    first.map((p) => p.name),
    ['Alice', 'Reed'],
  )
  const before = buildOffice('garden', {}, first, now + 1)
  const next = roster([a, b, { ...a, at: now + 2 }], prefs, now + 2)
  const after = buildOffice('garden', before.settings, next, now + 2)
  assert.deepEqual(before.assigned, after.assigned)
  assert.equal(after.occupied.get(2).name, 'Alice')
  const pinned = buildOffice('garden', { ...before.settings, pins: { 2: 'base' } }, next, now + 2)
  assert.equal(pinned.occupied.get(2).name, 'Reed')
  assert.equal(
    roster([{ ...b, session: 'new', worktreeLabel: 'Worktree 2' }], prefs, now + 3)[0].name,
    'Alice',
  )
  const legacy = filterPrefs({ studio: { cast: { seat2: cast.seat2 } } })
  assert.notEqual(roster([b], legacy, now + 2)[0].name, 'Reed')
  const automatic = roster(
    [
      { ...a, seat: undefined },
      { ...b, seat: undefined },
    ],
    prefs,
    now + 2,
  )
  assert.deepEqual(
    automatic.map((p) => p.worker),
    [id + ':codex1', 'codex1'],
  )
  assert.notEqual(automatic[0].name, automatic[1].name)
})

test('two fast siblings keep different characters within their shared timeline', () => {
  const { sessions } = collect([
    ['start', 'p'],
    ['start', 'p', 'a'],
    ['end', 'p', 'a'],
    ['start', 'p', 'b'],
    ['end', 'p', 'b'],
  ])
  assert.equal(new Set(sessions.map((p) => p.worker)).size, 3)
  assert.equal(new Set(sessions.map((p) => p.sprite)).size, 3)
  assert.equal(new Set(sessions.map((p) => p.name)).size, 3)
})
