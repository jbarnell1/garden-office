import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { startServer } from '../server.mjs'
import { assign, observe, pressing, daylight, currentSeason, example } from '../public/core.js'
import { filterPrefs } from '../lib/preferences.mjs'
import { readEvents, recordHook, hookConfig } from '../observer/index.mjs'

test('seat collisions never hide workers or create a sparse overflow floor', () => {
  for (const count of [1, 3, 6, 10, 25, 50]) {
    const entries = Array.from({ length: count }, (_, i) => ({ id: i, slot: i % 3 ? 4 : 2 }))
    const room = assign(entries)
    assert.equal(new Set(room.map((p) => p.floor * 6 + p.slot)).size, count)
    assert.equal(Math.max(...room.map((p) => p.floor)), Math.ceil(count / 6) - 1)
    assert.deepEqual(assign(entries.slice(0, -1)), room.slice(0, -1))
  }
})

test('clock, season and sample choices keep independent state', () => {
  assert.deepEqual(daylight(480), { gold: 0, dusk: 0 })
  assert.deepEqual(daylight(980), { gold: 1, dusk: 0 })
  assert.equal(daylight(1000).dusk, 0.5)
  assert.equal(daylight(1020).dusk, 1)
  assert.equal(currentSeason(11), 'Winter')
  assert.equal(currentSeason(3), 'Spring')
  assert.equal(example(0)[2].type, 'waiting')
  assert.equal(example(0, 'Sunday')[2].type, 'write')
})

test('current state ignores late events and distinguishes a child from the owner', () => {
  const events = [
    { session: 'aa', type: 'waiting', at: 100 },
    { session: 'aa', type: 'write', at: 200 },
    { session: 'aa', type: 'waiting', at: 110 },
    { session: 'aa', agent: 'bb', parent: 'aa', type: 'idle', at: 200 },
  ]
  const state = observe(events, 300)
  assert.equal(state.length, 2)
  assert.equal(state[0].type, 'write')
  assert.equal(state[1].parent, 'aa')
  assert.equal(observe(events, 400000)[0].type, 'stale')
  // Silence after a request is only somebody waiting.
  assert.equal(observe([...events, { session: 'aa', type: 'waiting', at: 300 }], 40000000)[0].type, 'waiting')
})

test('the room holds still for its own open requests, and only briefly for one it watches', () => {
  const asked = { type: 'waiting', at: 1000 }
  assert.ok(pressing(asked, 200000))
  assert.ok(!pressing(asked, 400000))
  assert.ok(pressing({ ...asked, invited: true }, 40000000))
  assert.ok(!pressing({ ...asked, type: 'read' }, 2000))
})

test('preferences cannot smuggle arbitrary fields or unsafe seat numbers', () => {
  const input = { name: 'June', slot: 4, sprite: 3, role: 'Writer' }
  assert.deepEqual(
    filterPrefs({
      minute: 5,
      secret: 'secret',
      custom: { seat3: input, seat1: { ...input, slot: -1 }, invalid: input },
    }),
    { custom: { seat3: input } },
  )
})

test('private launch path, local history, seat persistence and explicit deletion', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'garden-view-'))
  process.env.GARDEN_OFFICE_HOME = temp
  process.env.GARDEN_SEAT = '2'
  const app = await startServer({ projectPath: temp })
  t.after(async () => {
    await app.close()
    delete process.env.GARDEN_OFFICE_HOME
    delete process.env.GARDEN_SEAT
    await rm(temp, { recursive: true, force: true })
  })
  const origin = new URL(app.url).origin
  const get = (p) => fetch(app.url + p)
  assert.equal((await get('')).status, 200)
  assert.equal((await fetch(origin + '/api/project')).status, 403)
  assert.equal((await get('server.mjs')).status, 404)
  assert.equal(
    (await fetch(app.url + 'api/events', { headers: { origin: 'http://example.com' } })).status,
    403,
  )
  assert.equal((await get('api/clear')).status, 404)
  assert.equal((await get('api/plan?size=51')).status, 400)
  const plan = await (await get('api/plan?size=10&sample=1')).json()
  assert.equal(plan.roles.length, 10)
  const key = (await hookConfig(temp, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  await recordHook(key, 'claude', {
    session_id: 'private',
    cwd: temp,
    hook_event_name: 'Notification',
    notification_type: 'permission_prompt',
    prompt: 'private',
  })
  const events = await (await get('api/events')).json()
  assert.equal(events[0].seat, 2)
  assert.equal(events[0].type, 'waiting')
  assert.ok(!JSON.stringify(events).includes('private'))
  const post = (op, body) =>
    fetch(app.url + 'api/' + op, { method: 'POST', headers: { origin, 'x-garden': op }, body })
  assert.equal((await post('preferences', '{"minute":990}')).status, 200)
  assert.equal((await (await get('api/preferences')).json()).minute, 990)
  await post('clear')
  assert.deepEqual(await readEvents(temp), [])
})
