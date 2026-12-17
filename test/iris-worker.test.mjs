import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { irisWorker } from '../lib/iris-worker.mjs'
import { resident } from '../lib/resident.mjs'
import { digest } from '../observer/events.mjs'
import { verifyBulletin } from '../lib/bulletin.mjs'

const local = (hour, minute = 0) => new Date(2026, 11, 16, hour, minute).getTime()
const config = { source: 'copilot', interval: 1, budget: 2, keep: 5, quiet: true, topics: true }
const release = {
  tag_name: 'v1.2.3',
  published_at: new Date(local(7)).toISOString(),
  draft: false,
  prerelease: false,
  body: 'Private notes about worktrees',
  html_url: 'https://outside.invalid/',
}

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'iris-worker-'))
  const state = join(root, 'private')
  const handoff = join(root, 'handoff')
  await mkdir(handoff)
  const out = join(handoff, 'status.json')
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }))
  const calls = []
  const f = { root, state, out, handoff, calls, at: local(7, 59), get: async () => Response.json(release) }
  const secret = join(state, 'worker.json')
  f.secret = async () => JSON.parse(await readFile(secret, 'utf8'))
  f.current = async () => verifyBulletin(await readFile(out, 'utf8'), f.at)
  f.run = (action = 'start', extra = {}) =>
    irisWorker(
      action,
      {
        state,
        ...(action === 'init' && { out, config, hours: 48 }),
        ...extra,
      },
      {
        now: () => f.at,
        get: async (url, options) => {
          calls.push({ url, options })
          return f.get(url, options)
        },
      },
    )
  return f
}

test('worker publishes only signed observations, resumes after a restart and charges each attempt once', async (t) => {
  const f = await fixture(t)
  const { run, current, calls, state, out, handoff } = f
  const initial = await run('init')
  assert.equal(initial.sequence, 1)
  assert.equal((await current()).watch.next, local(8))
  await run()
  assert.equal(calls.length, 0)
  assert.equal((await current()).sequence, 2)
  f.at = local(8)
  await run()
  const first = await current()
  assert.equal(first.fingerprint, initial.fingerprint)
  assert.equal(first.sequence, 3)
  assert.equal(first.watch.used, 1)
  assert.deepEqual(first.watch.items, [
    { tag: 'v1.2.3', published: local(7), at: f.at, unread: true, topics: ['worktrees'] },
  ])
  f.at = local(8, 1)
  await run()
  assert.equal(calls.length, 1)
  const [{ url, options }] = calls
  assert.equal(url, 'https://api.github.com/repos/github/copilot-cli/releases/latest')
  assert.equal(options.method, 'GET')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'error')
  assert.equal(options.headers.Authorization, undefined)
  const secret = await f.secret()
  assert.ok(secret.privateKey)
  const raw = await readFile(out, 'utf8')
  assert.ok(!raw.includes(secret.privateKey))
  assert.doesNotMatch(raw, /private|\.invalid|worker\.json|residents|Private notes|token/i)
  assert.deepEqual(await readdir(handoff), ['status.json'])
  assert.deepEqual((await readdir(state)).sort(), ['residents', 'worker.json'])
  if (process.platform !== 'win32') {
    assert.equal((await stat(state)).mode & 0o077, 0)
    assert.equal((await stat(join(state, 'worker.json'))).mode & 0o077, 0)
  }
  await assert.rejects(run('init'))
  await assert.rejects(run('start', { config }))
  f.at = local(9)
  f.get = async () => new Response(null, { status: 503 })
  await run()
  f.at = local(16)
  await run()
  const limited = await current()
  assert.equal(limited.watch.used, 2)
  assert.equal(limited.watch.failed, true)
  assert.equal(limited.watch.state, 'limited')
  assert.equal(limited.watch.lastSuccess, local(8))
  assert.deepEqual(limited.watch.items, first.watch.items)
  assert.equal(calls.length, 2)
  const stopped = await run('stop')
  assert.equal(stopped.stopped, true)
  assert.equal((await current()).watch.state, 'paused')
  assert.equal((await current()).watch.next, undefined)
  assert.equal((await f.secret()).privateKey, undefined)
  assert.deepEqual(await run(), stopped)
  assert.deepEqual(await run('stop'), stopped)
  assert.equal(calls.length, 2)
})

test('a slow response signs both the earlier reservation and later success', async (t) => {
  const f = await fixture(t)
  await f.run('init')
  f.at = local(8)
  f.get = async () => {
    f.at += 1750
    return Response.json(release)
  }
  await f.run()
  const report = await f.current()
  assert.equal(report.watch.lastAttempt, local(8))
  assert.equal(report.watch.lastSuccess, local(8) + 1750)
  assert.equal(report.watch.items[0].at, report.watch.lastSuccess)
  assert.equal(report.at, report.watch.lastSuccess)
})

test('worker rejects unapproved settings, overlapping handoff folders and existing output', async (t) => {
  const { run, root, state, out } = await fixture(t)
  for (const bad of [
    { hours: 0 },
    { hours: 169 },
    { hours: 0.1 },
    { out: join(root, 'copy.json') },
    { out: join(state, 'copy.json') },
    { out: join(root, 'handoff', 'worker.txt') },
    { state: 'relative' },
    ...[
      { source: 'other' },
      { budget: 0 },
      { quiet: 'yes' },
      { topics: null },
      { keep: 50 },
      { interval: 90 },
      { quietDesk: true },
    ].map((patch) => ({ config: { ...config, ...patch } })),
  ])
    await assert.rejects(run('init', bad))
  await writeFile(out, '{}')
  await assert.rejects(run('init'))
  assert.equal(await readFile(out, 'utf8'), '{}')
  assert.deepEqual(await readdir(root), ['handoff'])
})

test('a concurrent stop cancels pending authority even if the old reader returns late', async (t) => {
  const f = await fixture(t)
  f.at = local(8)
  await f.run('init')
  let started, finish
  const entered = new Promise((resolve) => {
    started = resolve
  })
  f.get = (_, options) =>
    new Promise((resolve) => {
      finish = resolve
      started(options.signal)
    })
  const running = f.run()
  const signal = await entered
  assert.equal((await f.run()).sequence, 1)
  assert.equal(signal.aborted, false)
  const stop = await f.run('stop')
  assert.equal(stop.stopped, true)
  assert.equal(signal.aborted, true)
  finish(Response.json(release))
  await assert.rejects(running)
  assert.deepEqual(await f.run(), stop)
  const final = await f.current()
  assert.equal(final.stopped, true)
  assert.equal(final.watch.used, 1)
  assert.deepEqual(final.watch.items, [])
  assert.equal(f.calls.length, 1)
})

test('a changed or lost scheduler record cannot expand or restart a signed assignment', async (t) => {
  const f = await fixture(t)
  await f.run('init')
  const { project } = await f.secret()
  const path = join(f.state, 'residents', project, 'watch.json')
  const state = JSON.parse(await readFile(path, 'utf8'))
  state.watch.config.budget = 12
  await writeFile(path, JSON.stringify(state))
  f.at = local(8)
  await assert.rejects(f.run())
  await rename(path, path + '.old')
  await assert.rejects(f.run())
  assert.equal(f.calls.length, 0)
  assert.equal((await f.current()).sequence, 1)
  assert.equal((await f.run('stop')).stopped, true)
  assert.equal((await f.secret()).privateKey, undefined)
  assert.equal((await f.current()).stopped, true)
})

test('a separate office accepts the signed file, keeps local read state and stops scheduling', async (t) => {
  const f = await fixture(t)
  const first = await f.run('init')
  let localReads = 0
  const office = await resident(digest('office'), {
    home: join(f.root, 'office'),
    now: () => f.at,
    read: () => {
      localReads++
    },
  })
  const read = () => readFile(f.out, 'utf8')
  const sync = async ({ id, version }) =>
    office.request({ action: 'syncWorker', id, version, raw: await read() })
  try {
    const { watch: paired } = await office.request({
      action: 'pair',
      raw: await read(),
      fingerprint: first.fingerprint,
      source: config.source,
      topics: true,
      keep: 5,
      quietDesk: false,
    })
    assert.equal(paired.state, 'snapshot')
    f.at = local(8)
    await f.run()
    const { watch: found } = await sync(paired)
    assert.equal(found.items[0].unread, true)
    const { watch: seen } = await office.request({
      action: 'seen',
      id: found.id,
      version: found.version,
      tag: release.tag_name,
    })
    f.at = local(9)
    assert.equal((await office.tick()).watch.state, 'stale')
    await f.run()
    const { watch: current } = await sync(seen)
    assert.equal(current.state, 'snapshot')
    assert.deepEqual(current.items, seen.items)
    assert.equal((await sync(current)).status, 'unchanged')
    await f.run('stop')
    assert.equal((await sync(current)).watch.state, 'stopped')
    assert.equal((await office.tick()).watch.state, 'stopped')
    assert.equal(localReads, 0)
    assert.equal(f.calls.length, 2)
  } finally {
    await office.close()
  }
})

test('an expired worker never dispatches or reactivates even after a clock rollback', async (t) => {
  const f = await fixture(t)
  const first = await f.run('init', { hours: 1 })
  f.at = first.expires
  const expired = await f.run()
  assert.equal(expired.expired, true)
  assert.equal((await f.secret()).privateKey, undefined)
  f.at = local(8)
  assert.equal((await f.run()).expired, true)
  assert.equal(f.calls.length, 0)
  assert.equal((await f.current()).sequence, 1)
})

test('a damaged handoff cannot reset the budget or make the worker reuse a reserved sequence', async (t) => {
  const f = await fixture(t)
  await f.run('init')
  await writeFile(f.out, 'unrelated')
  f.at = local(8)
  await assert.rejects(f.run())
  assert.equal(await readFile(f.out, 'utf8'), 'unrelated')
  await rename(f.out, join(f.root, 'old'))
  const next = await f.run()
  assert.equal(next.sequence, 3)
  assert.equal((await f.current()).watch.used, 1)
  assert.equal(f.calls.length, 1)
  await writeFile(f.out, 'unrelated')
  await assert.rejects(f.run('stop'))
  assert.equal((await f.secret()).privateKey, undefined)
  await rename(f.out, join(f.root, 'old-stop'))
  assert.equal((await f.run()).stopped, true)
  assert.equal(f.calls.length, 1)
})

test('CLI prints only public pairing information and cannot override an assignment', async (t) => {
  const { state, out } = await fixture(t)
  const script = fileURLToPath(new URL('../scripts/iris-worker.mjs', import.meta.url))
  const run = (action, ...args) =>
    promisify(execFile)(process.execPath, [script, action, '--state', state, ...args], { timeout: 10000 })
  const args = [
    '--out',
    out,
    '--source',
    'codex',
    '--interval',
    '6',
    '--budget',
    '2',
    '--quiet',
    'true',
    '--keep',
    '5',
    '--hours',
    '24',
    '--topics',
    'false',
  ]
  await assert.rejects(run('init', ...args, '--hours', '24'))
  await assert.rejects(run('init', ...args.slice(0, -2)))
  const init = await run('init', ...args)
  const report = verifyBulletin(await readFile(out, 'utf8'))
  assert.ok(init.stdout.includes(report.fingerprint))
  assert.equal(init.stderr, '')
  assert.ok(!init.stdout.includes(state))
  await assert.rejects(run('start', '--source', 'claude'))
  assert.match((await run('stop')).stdout, /Worker stopped/)
  assert.match((await run('run')).stdout, /Worker stopped/)
})
