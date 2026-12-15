import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { startServer } from '../server.mjs'
import { recordHook } from '../observer/index.mjs'
import { projectKey } from '../observer/project.mjs'
import { readUsage } from '../observer/usage.mjs'

const script = fileURLToPath(new URL('../observer/usage.mjs', import.meta.url))
const session_id = 'private-session'
const context = { context_window: { remaining_percentage: 39.5 } }

async function fixture(t) {
  const base = tmpdir()
  const dir = await mkdtemp(join(base, 'garden-metrics-'))
  const home = join(dir, 'private home')
  const root = join(dir, 'local repository')
  const child = join(root, 'child')
  await mkdir(child, { recursive: true })
  const old = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  const server = await startServer({ projectPath: root })
  t.after(async () => {
    await server.close()
    if (old === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = old
    assert.equal(dirname(dir), base)
    await rm(dir, { recursive: true, force: true })
  })
  const project = await projectKey(root)
  const cache = join(home, 'usage', project)
  const get = async (endpoint = 'activity') => {
    const response = await fetch(server.url + 'api/' + endpoint)
    assert.equal(response.status, 200)
    return response.json()
  }
  const feed = (extra, flags = ['--enable'], path = root) => {
    const input = typeof extra === 'string' ? extra : JSON.stringify({ session_id, cwd: child, ...extra })
    const result = spawnSync(process.execPath, [script, '--project', path, ...flags], {
      input,
      encoding: 'utf8',
      windowsHide: true,
    })
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
    assert.equal(result.stderr, '')
  }
  const signal = (extra = {}, host = 'claude') =>
    recordHook(project, host, { cwd: root, session_id, hook_event_name: 'SessionStart', ...extra })
  return { cache, root, dir, get, feed, signal, url: server.url }
}

test('the side tap is silent, opt-in, bounded and scoped to an absolute project', async (t) => {
  const { feed, get, cache, dir } = await fixture(t)
  feed(context, [])
  feed(context, ['--enable'], '.')
  feed(context, ['--unknown'])
  feed('invalid JSON')
  feed({ ...context, extra: 'x'.repeat(130 * 1024) })
  feed({ ...context, cwd: dir })
  feed({ ...context, cwd: '.' })
  feed({ ...context, session_id: ' ' })
  feed({ ...context, agent_id: 'child' })
  feed({ context_window: { remaining_percentage: null } })
  feed({ context_window: { remaining_percentage: -1 }, rate_limits: { five_hour: { used_percentage: 101 } } })
  feed({ context_window: { remaining_percentage: '50' } })
  assert.equal((await get()).metrics, undefined)
  await assert.rejects(stat(cache), { code: 'ENOENT' })
})

test('only the matching live Claude parent receives validated values, with no raw status stored', async (t) => {
  const { cache, feed, get, signal } = await fixture(t)
  const resets_at = Math.floor(Date.now() / 1000) + 3600
  feed({
    ...context,
    transcript_path: 'private transcript',
    token: 'private token',
    model: { id: 'private model' },
    rate_limits: {
      five_hour: { used_percentage: 0, resets_at },
      seven_day: { used_percentage: 61 },
      spend_limit: { used_usd: 50 },
    },
  })
  assert.equal((await get()).metrics, undefined)
  await signal({}, 'codex')
  await signal({ hook_event_name: 'SubagentStart', agent_id: 'private child' })
  await signal({ session_id: 'another session' })
  assert.equal((await get()).metrics, undefined)
  await signal()
  const { metrics, events } = await get()
  const id = events.at(-1).session
  assert.ok(Number.isSafeInteger(metrics[id].at))
  assert.deepEqual(metrics, {
    [id]: { at: metrics[id].at, contextLeft: 39.5, used: 0, windowHours: 5, resetsAt: resets_at * 1000 },
  })
  assert.doesNotMatch(JSON.stringify(await get('events')), /contextLeft|resetsAt|private/)
  const [name] = await readdir(cache)
  assert.match(name, new RegExp('^\\d{13}-' + id + '\\.json$'))
  const data = JSON.parse(await readFile(join(cache, name), 'utf8'))
  assert.deepEqual(data, { contextLeft: 39.5, used: 0, resetsAt: resets_at * 1000 })
  feed({ context_window: { remaining_percentage: 0 } })
  assert.equal((await readdir(cache)).length, 1)
  assert.equal((await get()).metrics[id].contextLeft, 0)
  assert.equal((await get()).metrics[id].used, undefined)
  feed({ context_window: { remaining_percentage: null } })
  assert.equal((await get()).metrics, undefined)
  feed({ rate_limits: { five_hour: { used_percentage: 44 } } })
  assert.equal((await get()).metrics[id].used, 44)
  assert.equal((await get()).metrics[id].contextLeft, undefined)
  await signal({ hook_event_name: 'SessionEnd' })
  assert.equal((await get()).metrics, undefined)
})

test('expired, reset, malformed and cleared snapshots cannot populate a current session', async (t) => {
  const { feed, signal, get, cache, root, url } = await fixture(t)
  await signal()
  feed(context)
  const { events } = await get()
  const { session } = events[0]
  assert.deepEqual(await readUsage(root, events, Date.now() + 1), {})
  for (const extra of [
    { at: Date.now() - 301000 },
    { type: 'idle', at: Date.now() - 121000 },
    { branchChanged: true },
  ])
    assert.deepEqual(await readUsage(root, [{ ...events[0], ...extra }]), {})
  const path = join(cache, (await readdir(cache))[0])
  await writeFile(
    path,
    JSON.stringify({ contextLeft: 15, used: 58, resetsAt: Date.now() - 100, private: 'raw' }),
  )
  const { metrics } = await get()
  assert.deepEqual(metrics[session], { at: metrics[session].at, contextLeft: 15 })
  await writeFile(path, 'invalid JSON')
  assert.equal((await get()).metrics, undefined)
  await writeFile(path, '{"contextLeft":101}')
  assert.equal((await get()).metrics, undefined)
  await writeFile(path, '{"contextLeft":71}')
  await rename(path, join(cache, Date.now() - 300_000 + '-' + session + '.json'))
  assert.equal((await get()).metrics, undefined)
  assert.deepEqual(await readdir(cache), [])
  feed(context)
  feed('', ['--clear'])
  assert.deepEqual(await readdir(cache), [])
  assert.equal((await get()).events.length, 1)
  feed(context)
  const result = await fetch(url + 'api/clear', {
    method: 'POST',
    headers: { origin: new URL(url).origin, 'x-garden': 'clear' },
  })
  assert.equal(result.status, 200)
  assert.deepEqual(await readdir(cache), [])
  assert.deepEqual((await get()).events, [])
})
