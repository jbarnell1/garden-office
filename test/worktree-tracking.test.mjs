import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, realpath, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { readWorktreeOverview } from '../lib/worktree-overview.mjs'
import { remoteMovement } from '../public/worktree-overview.js'
import { digest } from '../observer/events.mjs'

// Manufacture local tracking refs directly. No fetch, push, model, hooks,
// existing repository or real network destination is needed.
async function example(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'garden-tracking-')))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'private-repo')
  await mkdir(path)
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(root, 'absent'),
    GIT_ALLOW_PROTOCOL: '',
    GIT_AUTHOR_NAME: 'fictional',
    GIT_AUTHOR_EMAIL: 'fictional@example.invalid',
    GIT_COMMITTER_NAME: 'fictional',
    GIT_COMMITTER_EMAIL: 'fictional@example.invalid',
  })
  const git = (...args) => execFileSync('git', args, { cwd: path, env, windowsHide: true, stdio: 'pipe' })
  git('init', '-q', '-b', 'private-main')
  for (let i = 0; i < 3; i++) git('commit', '-qm', 'sensitive-change-' + i, '--allow-empty')
  git('update-ref', 'refs/remotes/example/private-main', 'HEAD')
  git('checkout', '-qb', 'private-side', 'HEAD~2')
  git('config', 'remote.example.fetch', '+refs/heads/*:refs/remotes/example/*')
  git('config', 'branch.private-side.remote', 'example')
  git('config', 'branch.private-side.merge', 'refs/heads/private-main')
  return { root, path, git, marker: join(path, '.git', 'FETCH_HEAD') }
}

const tracking = { tracking: true }
const overview = (sources, body = tracking) => readWorktreeOverview({ sources: async () => sources }, body)
const tree = digest('checkout')
const ready = { tree, status: 'ready', behind: 2 }
const missing = { tree: digest('missing'), status: 'missing' }

test('local tracking counts tolerate unknown fetch times, ignore local upstreams and drop changed selections', async (t) => {
  const { path, marker, git } = await example(t)
  const source = { path, row: { id: tree } }
  const unavailable = { tree, status: 'unavailable' }
  const read = async () => (await overview([source])).rows[0]
  assert.deepEqual(await read(), ready)
  await writeFile(marker, 'secret ref and private remote URL')
  const when = new Date(Date.now() - 3600000)
  await utimes(marker, when, when)
  const fetchedAt = Math.floor((await stat(marker)).mtimeMs)
  const result = await overview([source, { path, row: { id: missing.tree, missing: true } }])
  assert.deepEqual(result.rows, [{ ...ready, fetchedAt }, missing])
  assert.doesNotMatch(JSON.stringify(result), /private|sensitive|secret|refs\/|example|branch/)
  const future = new Date(Date.now() + 3600000)
  await utimes(marker, future, future)
  assert.deepEqual(await read(), ready)
  const snapshots = [[source], [{ ...source, since: 2 }]]
  const moved = await readWorktreeOverview({ sources: async () => snapshots.shift() }, tracking)
  assert.deepEqual(moved.rows, [{ tree, status: 'changed' }])
  git('update-ref', 'refs/remotes/example/private-main', 'HEAD')
  assert.deepEqual(await read(), { ...ready, behind: 0 })
  git('config', 'branch.private-side.remote', '.')
  assert.deepEqual(await read(), unavailable)
  git('checkout', '--detach', '-q')
  assert.deepEqual(await read(), unavailable)
})

test('board request takes no Git input, filters stale labels and never silently calls a server for cancelled reads', async (t) => {
  for (const body of [
    { tracking: true, path: '.' },
    { tracking: true, ref: 'HEAD' },
    { tracking: false },
    { tracking: true, tree },
  ])
    await assert.rejects(overview([{ path: 'unused' }], body), RangeError)
  const fetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = fetch
  })
  let trees = [{ id: tree }]
  let calls = 0,
    response
  globalThis.fetch = async (path, options) => {
    calls++
    assert.equal(path, 'api/worktree-overview')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-Garden'], 'worktree-overview')
    assert.deepEqual(JSON.parse(options.body), tracking)
    return { ok: true, json: response }
  }
  const signal = new AbortController()
  signal.abort()
  assert.deepEqual(await remoteMovement(() => trees, signal.signal), [])
  assert.equal(calls, 0)
  const read = () => remoteMovement(() => trees)
  response = () => ({ rows: [ready], at: Date.now() })
  assert.deepEqual(await read(), [
    { tree, label: 'Current', behind: 2, caption: '2 commits behind · fetch time unknown' },
  ])
  const fetchedAt = Date.now() - 5 * 60000
  response = () => ({ rows: [{ ...ready, behind: 1, fetchedAt }], at: Date.now() })
  assert.deepEqual(await read(), [
    { tree, label: 'Current', behind: 1, fetchedAt, caption: '1 commit behind · fetch record 5m ago' },
  ])
  response = () => ({ rows: [ready], at: Date.now() - 60000 })
  assert.deepEqual(await read(), [])
  response = () => {
    trees = [{ id: digest('replacement') }]
    return { rows: [ready], at: Date.now() }
  }
  assert.deepEqual(await read(), [])
  trees = [{ id: tree, missing: true }]
  response = () => ({ rows: [ready], at: Date.now() })
  assert.deepEqual(await read(), [])
})

test('private board and default studio work over localhost without a checkout selection', async (t) => {
  const { root, path } = await example(t)
  const old = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(root, 'garden')
  const app = await startServer({ projectPath: path })
  try {
    const studio = await (await fetch(app.url)).text()
    assert.equal(await (await fetch(app.url + 'index.html')).text(), studio)
    const post = (headers) =>
      fetch(app.url + 'api/worktree-overview', {
        method: 'POST',
        headers,
        body: JSON.stringify(tracking),
      })
    assert.equal((await post({})).status, 403)
    const response = await post({ origin: new URL(app.url).origin, 'X-Garden': 'worktree-overview' })
    assert.equal(response.status, 200)
    assert.deepEqual((await response.json()).rows, [{ ...ready, tree: null }])
  } finally {
    await app.close()
    if (old) process.env.GARDEN_OFFICE_HOME = old
    else delete process.env.GARDEN_OFFICE_HOME
  }
})
