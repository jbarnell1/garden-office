import test from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { realpath } from 'node:fs/promises'
import { claudeSessions, readClaude } from '../lib/claude.mjs'
import { sessionKey, digest } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { claudeWatch, withClaude } from '../public/claude.js'
import { roster } from '../public/roster.js'
import { returnStory } from '../public/return-story.js'
import { startServer } from '../server.mjs'

const path = resolve('example project')
const project = digest('project')
const id = '96bd2093-be9b-40ef-b4fe-9b0b941bd55d'
const session = sessionKey(project, 'claude', id)
const example = { cwd: path, kind: 'interactive', status: 'busy', name: 'private', pid: 321, sessionId: id }
const waiting = { session, type: 'waiting', kind: 'background', request: 'permission' }
const now = Date.now()
const snapshot = { tree: null, rows: [waiting], at: now }
const event = {
  host: 'claude',
  id: digest('event'),
  session,
  type: 'read',
  at: now - 1000,
  model: 'claude-sonnet-4',
}

test('Claude status excludes nested projects, missing identities, ambiguous readings and raw metadata', () => {
  const normalize = (...rows) => claudeSessions(rows, path, project)
  const single = [{ session, kind: 'interactive', type: 'working' }]
  assert.deepEqual(normalize(example, example), single)
  assert.deepEqual(normalize(example, { ...example, status: 'idle' }), [])
  for (const patch of [
    { cwd: join(path, 'nested') },
    { cwd: path + '2' },
    { cwd: '.' },
    { cwd: null },
    { sessionId: 'raw' },
    { status: 'unknown' },
    { kind: 'external' },
    { kind: 'background', state: 'stopped' },
    { kind: 'background', state: 'failed' },
    { kind: 'background', state: 'done' },
  ])
    assert.deepEqual(normalize(null, { ...example, ...patch }), [])
  const background = {
    ...example,
    kind: 'background',
    state: 'blocked',
    status: 'waiting',
    waitingFor: 'permission prompt',
  }
  assert.deepEqual(normalize(background), [waiting])
  assert.deepEqual(normalize({ ...background, waitingFor: 'input needed' }), [
    { ...waiting, request: 'question' },
  ])
  assert.deepEqual(normalize({ ...background, waitingFor: 'login' }), [
    { session, type: 'waiting', kind: 'background' },
  ])
  assert.equal(normalize({ ...background, state: 'working', status: undefined })[0].type, 'working')
  assert.equal(normalize({ ...background, state: 'done', status: 'idle' })[0].type, 'idle')
  assert.throws(() => claudeSessions({}, path, project))
})

test('read only the selected checkout and discard a result when access changes', async () => {
  const cwd = await realpath('.')
  const key = await projectKey(cwd)
  let open = true,
    calls = 0
  const connections = { sources: () => (open ? [{ path: cwd }] : []) }
  const query = async (selected) => {
    calls++
    assert.equal(selected, cwd)
    return [{ ...example, cwd }]
  }
  const read = (body, cb = query) => readClaude(connections, body, cb)
  for (const body of [null, {}, { tree: 'path' }, { tree: null, cwd }, { tree: digest('unlinked') }])
    await assert.rejects(read(body), RangeError)
  const body = { tree: null }
  assert.equal(calls, 0)
  assert.deepEqual(await read(body), {
    status: 'ok',
    rows: [{ session: sessionKey(key, 'claude', id), type: 'working', kind: 'interactive' }],
  })
  assert.deepEqual(
    await read(body, () => {
      throw Object.assign(Error('secret'), { code: 'ENOENT' })
    }),
    { status: 'missing' },
  )
  assert.deepEqual(
    await read(body, () => {
      open = false
      return [{ ...example, cwd }]
    }),
    { status: 'unavailable' },
  )
})

test('server requires an explicit checkout, origin, scoped action and a bounded request', async (t) => {
  for (const explicit of [false, true]) {
    const server = await startServer(explicit ? { projectPath: '.' } : {})
    t.after(() => server.close())
    const url = server.url + 'api/claude'
    const post = (body, headers = {}) => fetch(url, { method: 'POST', body, headers })
    const headers = { origin: new URL(url).origin, 'x-garden': 'claude' }
    assert.equal((await post('{}', headers)).status, explicit ? 400 : 405)
    if (explicit) {
      assert.equal((await post('{}')).status, 403)
      assert.equal((await post('{}', { origin: headers.origin })).status, 403)
      assert.equal((await post('x'.repeat(100), headers)).status, 413)
    }
  }
})

test('a Claude observation seats a person and surfaces requests without inventing a journal', () => {
  const history = []
  const people = roster(withClaude(history, snapshot, [], now), {}, now)
  assert.equal(people.length, 1)
  assert.equal(people[0].type, 'waiting')
  const story = returnStory({ events: history, sessions: people, notes: [], now })
  assert.equal(story.needs[0].kind, 'permission')
  assert.deepEqual(story.moments, [])
  assert.deepEqual(history, [])
  assert.equal(withClaude(history, snapshot, [], now + 48000), history)
  assert.equal(withClaude(history, snapshot, [{ id: 'elsewhere' }], now), history)
})

test('hook and CLI share one worker, preserve tool details, and let newer host events win', () => {
  const history = [event]
  const busy = { ...snapshot, rows: [{ ...waiting, type: 'working', request: undefined }] }
  assert.equal(withClaude(history, busy, [], now), history)
  assert.equal(withClaude([{ ...event, at: now + 5 }], snapshot, [], now).length, 1)
  const people = roster(withClaude(history, snapshot, [], now), {}, now)
  assert.equal(people.length, 1)
  assert.equal(people[0].model, event.model)
  assert.equal(people[0].history[1].presence, 'background')
  const tree = digest('linked')
  const rows = withClaude([], { ...snapshot, tree }, [{ id: tree, label: 'Worktree 2' }], now)
  assert.equal(rows[0].linked, true)
  assert.equal(rows[0].worktreeLabel, 'Worktree 2')
  assert.equal(withClaude([], { ...snapshot, tree }, [{ id: tree, missing: true }], now).length, 0)
})

test('a listing cannot count a helper’s request a second time', () => {
  const lead = { ...event, type: 'idle', at: now - 1000 }
  const helper = { ...event, id: digest('ask'), agent: digest('helper'), parent: event.session, at: now - 2000 }
  const waiting = { ...snapshot, rows: snapshot.rows.map((r) => ({ ...r, type: 'waiting' })) }
  const asking = [{ ...helper, type: 'waiting', request: 'permission' }, lead]
  assert.equal(withClaude(asking, waiting, [], now), asking)
  // Once the helper has moved on, the listing's word counts again.
  for (const change of [{ type: 'read' }, { type: 'waiting', handled: true }])
    assert.equal(withClaude([{ ...helper, ...change }, lead], waiting, [], now).length, 3)
})

test('unassigned sessions from three hosts keep distinct workers and costumes', () => {
  const rows = ['claude', 'codex', 'copilot'].map((host) => ({
    ...event,
    session: sessionKey(project, host, id),
    host,
  }))
  const cast = roster(rows, {}, now)
  assert.equal(new Set(cast.map((p) => p.name)).size, 3)
  assert.equal(new Set(cast.map((p) => p.sprite)).size, 3)
  assert.equal(new Set(cast.map((p) => p.worker)).size, 3)
})

test('watching is opt-in, throttled and revocable even mid-read', async () => {
  const complete = []
  let at = now
  const watch = claudeWatch(
    () => {},
    (tree) => new Promise((done) => complete.push({ tree, done })),
    () => at,
  )
  await watch.tick()
  assert.equal(complete.length, 0)
  watch.toggle(null)
  await watch.tick()
  assert.equal(complete.length, 1)
  const other = digest('tree')
  watch.toggle(other)
  complete[0].done({ status: 'ok', rows: [waiting] })
  complete[1].done({ status: 'ok', rows: [] })
  await Promise.resolve()
  assert.equal(watch.state.snapshot.tree, other)
  assert.equal(watch.state.snapshot.rows.length, 0)
  await watch.tick()
  assert.equal(complete.length, 2)
  at += 21000
  const job = watch.tick()
  watch.toggle(other)
  complete[2].done({ status: 'ok', rows: [waiting] })
  await job
  assert.equal(watch.state.snapshot, undefined)
  assert.equal(watch.state.target, undefined)
  watch.toggle(null)
  complete[3].done({ status: 'missing' })
  await Promise.resolve()
  assert.equal(watch.state.target, undefined)
  assert.match(watch.state.error, /not found/)
})
